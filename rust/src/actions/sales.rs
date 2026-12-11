use laravel::db;
use laravel::model::{create, update};
use serde::Serialize;
use serde_json::Value;

use super::{ActionError, SALE_UNITS, fixed_money, reject, round_money, settle, to_i32, unit_factor};
use crate::models::{Product, Sale, SaleItem, Variant};
use crate::support::input::{int_in, integer, one_of, text};
use crate::support::json::{iso_timestamp, money};

const PAYMENT_METHODS: [&str; 2] = ["Efectivo", "Yape/Plin"];

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SaleTicket {
    id: i32,
    created_at: String,
    customer_name: Option<String>,
    customer_doc: Option<String>,
    payment_method: String,
    total: f64,
    items: Vec<TicketItem>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TicketItem {
    product_name: String,
    variant_label: String,
    unit: String,
    quantity: i64,
    unit_price: f64,
    subtotal: f64,
}

struct SaleLine {
    variant_id: f64,
    unit: &'static str,
    quantity: i64,
}

struct PricedItem {
    variant_id: i32,
    ticket: TicketItem,
    base_units: i64,
}

/// Registers a sale and takes its units out of stock in one transaction.
pub async fn register(input: &Value) -> Result<SaleTicket, ActionError> {
    let Some(lines) = input
        .get("lines")
        .and_then(Value::as_array)
        .filter(|lines| !lines.is_empty())
    else {
        return invalid("Agrega al menos un producto.");
    };
    if lines.len() > 60 {
        return invalid("Demasiados ítems en una sola venta.");
    }
    let Some(payment_method) = one_of(input.get("paymentMethod"), &PAYMENT_METHODS) else {
        return invalid("Medio de pago no válido.");
    };

    let customer_name = Some(text(input.get("customerName"), 80)).filter(|name| !name.is_empty());
    let customer_doc = Some(text(input.get("customerDoc"), usize::MAX)).filter(|doc| !doc.is_empty());
    if customer_doc.as_deref().is_some_and(|doc| !is_document(doc)) {
        return invalid("El DNI debe tener 8 dígitos o el RUC 11 dígitos.");
    }

    let lines = merge_lines(lines)?;

    let ticket = db::transaction(async |_| {
        let items = price_lines(&lines).await?;

        let total = round_money(items.iter().map(|item| item.ticket.subtotal).sum());
        let rows: Vec<NewSaleItem> = items
            .iter()
            .map(|item| NewSaleItem {
                variant_id: item.variant_id,
                product_name: &item.ticket.product_name,
                variant_label: &item.ticket.variant_label,
                unit: &item.ticket.unit,
                quantity: item.ticket.quantity,
                base_units: item.base_units,
                unit_price: item.ticket.unit_price,
                subtotal: item.ticket.subtotal,
            })
            .collect();
        let sale = insert_sale(
            customer_name.clone(),
            customer_doc.clone(),
            payment_method,
            total,
            &rows,
        )
        .await?;

        Ok(SaleTicket {
            id: sale.id,
            created_at: iso_timestamp(&sale.created_at),
            customer_name: customer_name.clone(),
            customer_doc: customer_doc.clone(),
            payment_method: payment_method.to_string(),
            total,
            items: items.into_iter().map(|item| item.ticket).collect(),
        })
    })
    .await;

    settle(ticket, "No se pudo registrar la venta. Inténtalo nuevamente.")
}

/// One line of a sale about to be stored.
pub(super) struct NewSaleItem<'a> {
    pub variant_id: i32,
    pub product_name: &'a str,
    pub variant_label: &'a str,
    pub unit: &'a str,
    pub quantity: i64,
    pub base_units: i64,
    pub unit_price: f64,
    pub subtotal: f64,
}

/// Stores a sale and its items; callers run it inside their own transaction.
pub(super) async fn insert_sale(
    customer_name: Option<String>,
    customer_doc: Option<String>,
    payment_method: &str,
    total: f64,
    items: &[NewSaleItem<'_>],
) -> laravel::Result<Sale> {
    let sale = create!(Sale {
        customer_name,
        customer_doc,
        payment_method,
        total: fixed_money(total)?,
    })
    .await?;

    for item in items {
        create!(SaleItem {
            sale_id: sale.id,
            variant_id: item.variant_id,
            product_name: item.product_name,
            variant_label: item.variant_label,
            unit: item.unit,
            quantity: to_i32(item.quantity)?,
            base_units: to_i32(item.base_units)?,
            unit_price: fixed_money(item.unit_price)?,
            subtotal: fixed_money(item.subtotal)?,
        })
        .await?;
    }

    Ok(sale)
}

/// Validates every line and adds up repeated variant and unit pairs, keeping their first position.
fn merge_lines(lines: &[Value]) -> Result<Vec<SaleLine>, ActionError> {
    let mut merged: Vec<SaleLine> = Vec::new();

    for line in lines {
        // The reference reads `line.variantId` without a guard, so a `null` line is a server error...
        if line.is_null() {
            return Err(ActionError::Internal);
        }
        let Some(variant_id) = integer(line.get("variantId")).filter(|id| *id > 0.0) else {
            return invalid("Producto no válido.");
        };
        let Some(unit) = one_of(line.get("unit"), &SALE_UNITS) else {
            return invalid("Unidad de venta no válida.");
        };
        let Some(quantity) = int_in(line.get("quantity"), 1.0, 1000.0) else {
            return invalid("Las cantidades deben ser enteros entre 1 y 1000.");
        };

        match merged.iter_mut().find(|l| l.variant_id == variant_id && l.unit == unit) {
            Some(existing) => existing.quantity += quantity,
            None => merged.push(SaleLine {
                variant_id,
                unit,
                quantity,
            }),
        }
    }

    Ok(merged)
}

/// Locks the sold variants, prices each line, and takes the units out of stock.
async fn price_lines(lines: &[SaleLine]) -> laravel::Result<Vec<PricedItem>> {
    let mut ids: Vec<i32> = Vec::new();
    for line in lines {
        let id = to_i32(line.variant_id as i64)?;
        if !ids.contains(&id) {
            ids.push(id);
        }
    }

    let variants = Variant::query()
        .filter(Variant::id.is_in(ids.clone()))
        .lock_for_update()
        .get()
        .await?;
    let products = Product::query()
        .filter(Product::id.is_in(variants.iter().map(|v| v.product_id).collect::<Vec<_>>()))
        .get()
        .await?;
    let rows: Vec<(Variant, &Product)> = variants
        .into_iter()
        .filter_map(|variant| {
            let product = products.iter().find(|p| p.id == variant.product_id)?;
            Some((variant, product))
        })
        .collect();
    if rows.len() != ids.len() {
        return reject("Algún producto ya no está disponible.");
    }

    let mut needed: Vec<(i32, i64)> = Vec::new();
    let mut items = Vec::new();
    for line in lines {
        let id = line.variant_id as i32;
        let (variant, product) = rows.iter().find(|(v, _)| v.id == id).expect("locked variant");
        let factor = unit_factor(product.pack_size, product.box_size, line.unit);
        if line.unit != "Unidad" && factor <= 1 {
            return reject(format!(
                "{} no se vende por {}.",
                product.name,
                line.unit.to_lowercase()
            ));
        }

        let unit_price = round_money(money(&variant.price) * f64::from(factor));
        let base_units = i64::from(factor) * line.quantity;
        match needed.iter_mut().find(|(variant_id, _)| *variant_id == id) {
            Some((_, units)) => *units += base_units,
            None => needed.push((id, base_units)),
        }

        items.push(PricedItem {
            variant_id: id,
            base_units,
            ticket: TicketItem {
                product_name: product.name.clone(),
                variant_label: variant.label.clone(),
                unit: unit_label(line.unit, factor),
                quantity: line.quantity,
                unit_price,
                subtotal: round_money(unit_price * line.quantity as f64),
            },
        });
    }

    for (id, units) in &needed {
        let (variant, product) = rows.iter().find(|(v, _)| v.id == *id).expect("locked variant");
        if *units > i64::from(variant.stock) {
            return reject(format!(
                "Stock insuficiente: {} ({}). Disponible: {} u.",
                product.name, variant.label, variant.stock
            ));
        }
    }
    for (id, units) in needed {
        let units = to_i32(units)?;
        update!(Variant::query().filter(Variant::id.eq(id)) { stock -= units }).await?;
    }

    Ok(items)
}

fn unit_label(unit: &str, factor: i32) -> String {
    if unit == "Unidad" {
        unit.to_string()
    } else {
        format!("{unit} x{factor}")
    }
}

/// A DNI has 8 digits and a RUC 11.
fn is_document(doc: &str) -> bool {
    matches!(doc.len(), 8 | 11) && doc.bytes().all(|byte| byte.is_ascii_digit())
}

fn invalid<T>(message: &str) -> Result<T, ActionError> {
    Err(ActionError::Invalid(message.to_string()))
}

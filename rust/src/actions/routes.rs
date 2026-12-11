//! Street routes, ported from the reference's `server/actions/routes.ts`.

use laravel::db;
use laravel::model::{create, update};
use serde::Serialize;
use serde_json::Value;

use super::sales::{NewSaleItem, insert_sale};
use super::{ActionError, fixed_money, reject, round_money, settle, to_i32};
use crate::models::{Product, RouteItem, ShopRoute, Variant};
use crate::support::date_range::TIME_ZONE;
use crate::support::input::{int_in, integer, text};
use crate::support::json::money;

const MAX_QTY: f64 = 5000.0;
const MAX_AMOUNT: f64 = 1_000_000.0;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Dispatched {
    route_id: i32,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RouteClosing {
    route_id: i32,
    sale_id: Option<i32>,
    total: f64,
    system_total: f64,
    cash_amount: f64,
    yape_amount: f64,
    units_sold: i64,
    units_returned: i64,
    payment_method: &'static str,
}

struct SoldItem {
    variant_id: i32,
    product_name: String,
    variant_label: String,
    sold: i64,
    unit_price: f64,
    subtotal: f64,
}

/// Takes the listed units out of stock and opens the shop's single active route.
pub async fn dispatch(input: &Value) -> Result<Dispatched, ActionError> {
    let name = text(input.get("name"), 60);
    let Some(lines) = input
        .get("lines")
        .and_then(Value::as_array)
        .filter(|lines| !lines.is_empty())
    else {
        return invalid("Agrega al menos un producto.");
    };
    if lines.len() > 200 {
        return invalid("Demasiados productos en una sola ruta.");
    }

    let mut merged: Vec<(f64, i64)> = Vec::new();
    for line in lines {
        // The reference reads `line.variantId` without a guard, so a `null` line is a server error.
        if line.is_null() {
            return Err(ActionError::Internal);
        }
        let Some(variant_id) = integer(line.get("variantId")).filter(|id| *id > 0.0) else {
            return invalid("Producto no válido.");
        };
        let Some(quantity) = int_in(line.get("quantity"), 1.0, MAX_QTY) else {
            return invalid("Las cantidades deben ser enteros positivos.");
        };
        match merged.iter_mut().find(|(id, _)| *id == variant_id) {
            Some((_, total)) => *total += quantity,
            None => merged.push((variant_id, quantity)),
        }
    }

    let route_id = db::transaction(async |_| {
        let active = ShopRoute::query()
            .filter(ShopRoute::status.eq("active"))
            .lock_for_update()
            .first()
            .await?;
        if active.is_some() {
            return reject("Ya hay una ruta activa. Ciérrala antes de iniciar otra.");
        }

        let mut wanted: Vec<(i32, i32)> = Vec::new();
        for (id, quantity) in &merged {
            wanted.push((to_i32(*id as i64)?, to_i32(*quantity)?));
        }
        let variants = Variant::query()
            .filter(Variant::id.is_in(wanted.iter().map(|(id, _)| *id).collect::<Vec<_>>()))
            .order_by(Variant::id.asc())
            .lock_for_update()
            .get()
            .await?;
        let products = Product::query()
            .filter(Product::id.is_in(variants.iter().map(|v| v.product_id).collect::<Vec<_>>()))
            .get()
            .await?;
        let rows: Vec<(Variant, &Product, i32)> = variants
            .into_iter()
            .filter_map(|variant| {
                let product = products.iter().find(|p| p.id == variant.product_id)?;
                let (_, quantity) = wanted.iter().find(|(id, _)| *id == variant.id)?;
                Some((variant, product, *quantity))
            })
            .collect();
        if rows.len() != wanted.len() {
            return reject("Algún producto ya no está disponible.");
        }

        for (variant, product, quantity) in &rows {
            if *quantity > variant.stock {
                return reject(format!(
                    "Stock insuficiente: {} ({}). Disponible: {} u.",
                    product.name, variant.label, variant.stock
                ));
            }
        }

        let name = if name.is_empty() { default_name()? } else { name.clone() };
        let route = create!(ShopRoute { name }).await?;

        for (variant, _, quantity) in &rows {
            let quantity = *quantity;
            update!(Variant::query().filter(Variant::id.eq(variant.id)) { stock -= quantity }).await?;
        }
        for (variant, product, quantity) in &rows {
            create!(RouteItem {
                route_id: route.id,
                variant_id: variant.id,
                product_name: &product.name,
                variant_label: &variant.label,
                unit_price: &variant.price,
                quantity_out: *quantity,
            })
            .await?;
        }

        Ok(route.id)
    })
    .await;

    settle(route_id, "No se pudo registrar la salida. Inténtalo nuevamente.").map(|route_id| Dispatched { route_id })
}

/// Closes the active route: restocks returns, records what was sold as one sale, and stores the payment split.
pub async fn close(input: &Value) -> Result<RouteClosing, ActionError> {
    let Some(route_id) = integer(input.get("routeId")).filter(|id| *id > 0.0) else {
        return invalid("Ruta no válida.");
    };
    let (Some(collected), Some(cash), Some(yape)) = (
        amount(input.get("collectedTotal")),
        amount(input.get("cashAmount")),
        amount(input.get("yapeAmount")),
    ) else {
        return invalid("Los montos deben ser números válidos de 0 o más.");
    };
    let (collected, cash, yape) = (round_money(collected), round_money(cash), round_money(yape));
    if ((cash + yape) * 100.0).round() != (collected * 100.0).round() {
        return invalid("Efectivo + Yape debe ser igual al Total Real Cobrado.");
    }
    let payment_method = match (cash > 0.0, yape > 0.0) {
        (true, true) => "Mixto",
        (_, true) => "Yape/Plin",
        _ => "Efectivo",
    };
    let Some(returns) = input.get("returns").and_then(Value::as_array) else {
        return invalid("Datos de retorno no válidos.");
    };

    let mut returned: Vec<(f64, f64)> = Vec::new();
    for entry in returns {
        // The reference reads `r.itemId` without a guard, so a `null` entry is a server error.
        if entry.is_null() {
            return Err(ActionError::Internal);
        }
        let (Some(item_id), Some(back)) = (
            integer(entry.get("itemId")),
            integer(entry.get("returned")).filter(|back| *back >= 0.0),
        ) else {
            return invalid("Las cantidades de retorno deben ser enteros de 0 o más.");
        };
        match returned.iter_mut().find(|(id, _)| *id == item_id) {
            Some((_, value)) => *value = back,
            None => returned.push((item_id, back)),
        }
    }

    let closing = db::transaction(async |_| {
        let Some(route) = ShopRoute::query()
            .filter(ShopRoute::id.eq(to_i32(route_id as i64)?))
            .filter(ShopRoute::status.eq("active"))
            .lock_for_update()
            .first()
            .await?
        else {
            return reject("Esta ruta ya fue cerrada o no existe.");
        };

        let items = RouteItem::query()
            .filter(RouteItem::route_id.eq(route.id))
            .order_by(RouteItem::id.asc())
            .get()
            .await?;

        let (mut units_sold, mut units_returned) = (0_i64, 0_i64);
        let mut sold_items: Vec<SoldItem> = Vec::new();
        for item in items {
            let back = returned
                .iter()
                .find(|(id, _)| *id == f64::from(item.id))
                .map_or(0.0, |(_, back)| *back);
            if back > f64::from(item.quantity_out) {
                return reject(format!(
                    "{} ({}): no pueden regresar más de {} u.",
                    item.product_name, item.variant_label, item.quantity_out
                ));
            }
            let back = back as i32;
            let sold = i64::from(item.quantity_out - back);
            units_sold += sold;
            units_returned += i64::from(back);

            update!(RouteItem::query().filter(RouteItem::id.eq(item.id)) { quantity_returned: Some(back) }).await?;
            if back > 0 {
                update!(Variant::query().filter(Variant::id.eq(item.variant_id)) { stock += back }).await?;
            }
            if sold > 0 {
                let unit_price = money(&item.unit_price);
                sold_items.push(SoldItem {
                    variant_id: item.variant_id,
                    product_name: item.product_name,
                    variant_label: item.variant_label,
                    sold,
                    unit_price,
                    subtotal: round_money(unit_price * sold as f64),
                });
            }
        }

        let system_total = round_money(sold_items.iter().map(|item| item.subtotal).sum());
        if sold_items.is_empty() && collected > 0.0 {
            return reject("No hay unidades vendidas: el total cobrado debe ser S/ 0.00.");
        }

        let sale_id = if sold_items.is_empty() {
            None
        } else {
            let rows: Vec<NewSaleItem> = sold_items
                .iter()
                .map(|item| NewSaleItem {
                    variant_id: item.variant_id,
                    product_name: &item.product_name,
                    variant_label: &item.variant_label,
                    unit: "Unidad",
                    quantity: item.sold,
                    base_units: item.sold,
                    unit_price: item.unit_price,
                    subtotal: item.subtotal,
                })
                .collect();
            Some(
                insert_sale(Some(route.name.clone()), None, payment_method, collected, &rows)
                    .await?
                    .id,
            )
        };

        update!(ShopRoute::query().filter(ShopRoute::id.eq(route.id)) {
            status: "closed",
            payment_method: Some(payment_method),
            sale_id: sale_id,
            total: Some(fixed_money(collected)?),
            system_total: Some(fixed_money(system_total)?),
            cash_amount: Some(fixed_money(cash)?),
            yape_amount: Some(fixed_money(yape)?),
            closed_at: Some(laravel::now().timestamp()),
        })
        .await?;

        Ok(RouteClosing {
            route_id: route.id,
            sale_id,
            total: collected,
            system_total,
            cash_amount: cash,
            yape_amount: yape,
            units_sold,
            units_returned,
            payment_method,
        })
    })
    .await;

    settle(closing, "No se pudo cerrar la ruta. Inténtalo nuevamente.")
}

/// `isMoney`: a finite JSON number from 0 to 1,000,000.
fn amount(value: Option<&Value>) -> Option<f64> {
    value?
        .as_f64()
        .filter(|number| number.is_finite() && (0.0..=MAX_AMOUNT).contains(number))
}

/// `Ruta ${toLocaleDateString('es-PE', { timeZone: 'America/Lima' })}`, for example `Ruta 5/1/2026`.
fn default_name() -> laravel::Result<String> {
    let today = laravel::now().in_tz(TIME_ZONE)?.date();
    Ok(format!("Ruta {}/{}/{}", today.day(), today.month(), today.year()))
}

fn invalid<T>(message: &str) -> Result<T, ActionError> {
    Err(ActionError::Invalid(message.to_string()))
}

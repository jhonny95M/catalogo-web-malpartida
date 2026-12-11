use laravel::db;
use laravel::model::{create, update};
use laravel::numeric::Decimal;
use serde_json::Value;

use super::{ActionError, SALE_UNITS, fixed_money, reject, settle, to_i32, unit_factor};
use crate::models::{Product, StockEntry, Variant};
use crate::support::input::{MAX_SAFE_INTEGER, int_in, js_number, one_of, text};

const CATEGORIES: [&str; 4] = ["Mercería", "Librería", "Licores", "Varios"];
const VARIANT_TYPES: [&str; 5] = ["Color", "Tamaño", "Medida", "Tipo", "Sabor"];

struct ProductData {
    code: String,
    name: String,
    brand: String,
    category: &'static str,
    variant_type: &'static str,
    image: Option<String>,
    discount: Option<i32>,
    pack_size: i32,
    box_size: i32,
    variants: Vec<VariantData>,
}

struct VariantData {
    id: Option<i64>,
    label: String,
    swatch: Option<String>,
    price: Decimal,
    initial_stock: i32,
}

/// A validation failure, or `Unexpected` where the reference would throw a `TypeError`.
enum Invalid {
    Message(String),
    Unexpected,
}

/// Creates a product with its variants, recording each variant's initial stock.
pub async fn create(input: &Value) -> Result<(), ActionError> {
    const FALLBACK: &str = "No se pudo registrar el producto.";
    let data = validate(input).map_err(|invalid| into_action_error(invalid, FALLBACK))?;

    let result = db::transaction(async |_| {
        if Product::first_where(Product::code.eq(&data.code)).await?.is_some() {
            return reject(format!("El código {} ya existe.", data.code));
        }

        let product = create!(Product {
            code: &data.code,
            name: &data.name,
            brand: &data.brand,
            category: data.category,
            variant_type: data.variant_type,
            image: data.image.clone(),
            discount: data.discount,
            pack_size: data.pack_size,
            box_size: data.box_size,
        })
        .await?;
        for variant in &data.variants {
            add_variant(product.id, variant).await?;
        }

        Ok(())
    })
    .await;

    settle(result, FALLBACK)
}

/// Updates a product and its variants; existing variants keep their stock, new ones record it.
pub async fn update(product_id: &str, input: &Value) -> Result<(), ActionError> {
    const FALLBACK: &str = "No se pudo actualizar el producto.";
    let product_id = js_number(product_id);
    if product_id.fract() != 0.0 || !(1.0..=MAX_SAFE_INTEGER).contains(&product_id) {
        return Err(ActionError::Invalid("Producto no válido.".to_string()));
    }
    let data = validate(input).map_err(|invalid| into_action_error(invalid, FALLBACK))?;

    let result = db::transaction(async |_| {
        let product_id = to_i32(product_id as i64)?;

        let taken = Product::query()
            .filter(Product::code.eq(&data.code))
            .filter(Product::id.ne(product_id))
            .first()
            .await?;
        if taken.is_some() {
            return reject(format!("El código {} ya pertenece a otro producto.", data.code));
        }

        let updated = update!(Product::query().filter(Product::id.eq(product_id)) {
            code: &data.code,
            name: &data.name,
            brand: &data.brand,
            category: data.category,
            variant_type: data.variant_type,
            image: data.image.clone(),
            discount: data.discount,
            pack_size: data.pack_size,
            box_size: data.box_size,
        })
        .await?;
        if updated == 0 {
            return reject("El producto ya no existe.");
        }

        for variant in &data.variants {
            match variant.id {
                Some(id) => {
                    let id = to_i32(id)?;
                    update!(Variant::query().filter(Variant::id.eq(id)).filter(Variant::product_id.eq(product_id)) {
                        label: &variant.label,
                        swatch: variant.swatch.clone(),
                        price: &variant.price,
                    })
                    .await?;
                }
                None => add_variant(product_id, variant).await?,
            }
        }

        Ok(())
    })
    .await;

    settle(result, FALLBACK)
}

/// Receives merchandise: records the entry and adds its base units to the variant's stock.
pub async fn add_stock_entry(input: &Value) -> Result<(), ActionError> {
    const FALLBACK: &str = "No se pudo registrar la entrada de mercadería.";
    let Some(variant_id) = int_in(input.get("variantId"), 1.0, MAX_SAFE_INTEGER) else {
        return invalid("Selecciona un producto.");
    };
    let Some(unit) = one_of(input.get("unit"), &SALE_UNITS) else {
        return invalid("Unidad no válida.");
    };
    let Some(quantity) = int_in(input.get("quantity"), 1.0, 100_000.0) else {
        return invalid("La cantidad debe ser un entero mayor a 0.");
    };
    let note = Some(text(input.get("note"), 140)).filter(|note| !note.is_empty());

    let result = db::transaction(async |_| {
        let variant_id = to_i32(variant_id)?;
        let product = match Variant::find(variant_id).await? {
            Some(variant) => Product::find(variant.product_id).await?,
            None => None,
        };
        let Some(product) = product else {
            return reject("El producto ya no existe.");
        };

        let factor = unit_factor(product.pack_size, product.box_size, unit);
        if unit != "Unidad" && factor <= 1 {
            return reject(format!("Este producto no maneja {}s.", unit.to_lowercase()));
        }
        let base_units = to_i32(i64::from(factor) * quantity)?;

        update!(Variant::query().filter(Variant::id.eq(variant_id)) { stock += base_units }).await?;
        create!(StockEntry {
            variant_id,
            unit,
            quantity: to_i32(quantity)?,
            base_units,
            note: note.clone(),
        })
        .await?;

        Ok(())
    })
    .await;

    settle(result, FALLBACK)
}

async fn add_variant(product_id: i32, variant: &VariantData) -> laravel::Result<()> {
    let created = create!(Variant {
        product_id,
        label: &variant.label,
        swatch: variant.swatch.clone(),
        price: &variant.price,
        stock: variant.initial_stock,
    })
    .await?;

    if variant.initial_stock > 0 {
        create!(StockEntry {
            variant_id: created.id,
            unit: "Unidad",
            quantity: variant.initial_stock,
            base_units: variant.initial_stock,
            note: Some("Stock inicial".to_string()),
        })
        .await?;
    }

    Ok(())
}

/// The reference's `validateProduct`, with its checks in the same order.
fn validate(input: &Value) -> Result<ProductData, Invalid> {
    let code = text(input.get("code"), 20).to_uppercase();
    let name = text(input.get("name"), 120);
    let brand = text(input.get("brand"), 60);
    if !is_product_code(&code) {
        return message("El código solo admite letras, números y guiones.");
    }
    if name.chars().count() < 2 {
        return message("Ingresa el nombre del producto.");
    }
    if brand.is_empty() {
        return message("Ingresa la marca.");
    }
    let Some(category) = one_of(input.get("category"), &CATEGORIES) else {
        return message("Categoría no válida.");
    };
    let Some(variant_type) = one_of(input.get("variantType"), &VARIANT_TYPES) else {
        return message("Tipo de atributo no válido.");
    };
    let image = input
        .get("image")
        .and_then(Value::as_str)
        .filter(|image| is_product_image(image))
        .map(str::to_string);
    let discount = match input.get("discount") {
        None | Some(Value::Null) => None,
        Some(discount) => match int_in(Some(discount), 1.0, 90.0) {
            Some(discount) => Some(discount as i32),
            None => return message("El descuento debe estar entre 1% y 90%."),
        },
    };
    let (Some(pack_size), Some(box_size)) = (
        int_in(input.get("packSize"), 1.0, 10_000.0),
        int_in(input.get("boxSize"), 1.0, 100_000.0),
    ) else {
        return message("Las equivalencias de paquete y caja deben ser números enteros positivos.");
    };
    if box_size > 1 && box_size < pack_size {
        return message("La caja debe contener al menos un paquete.");
    }
    let Some(variants) = input
        .get("variants")
        .and_then(Value::as_array)
        .filter(|variants| (1..=20).contains(&variants.len()))
    else {
        return message("Agrega entre 1 y 20 variantes.");
    };

    Ok(ProductData {
        code,
        name,
        brand,
        category,
        variant_type,
        image,
        discount,
        pack_size: pack_size as i32,
        box_size: box_size as i32,
        variants: variants.iter().map(validate_variant).collect::<Result<_, _>>()?,
    })
}

fn validate_variant(variant: &Value) -> Result<VariantData, Invalid> {
    if variant.is_null() {
        return Err(Invalid::Unexpected);
    }

    let label = text(variant.get("label"), 40);
    if label.is_empty() {
        return message("Cada variante necesita un nombre (ej. color o medida).");
    }
    let swatch = variant
        .get("swatch")
        .and_then(Value::as_str)
        .filter(|swatch| is_swatch(swatch))
        .map(str::to_string);
    let Some(price) = variant
        .get("price")
        .and_then(Value::as_f64)
        .filter(|price| price.is_finite() && *price > 0.0 && *price <= 100_000.0)
    else {
        return message(&format!("Precio no válido para \"{label}\"."));
    };
    let Some(initial_stock) = int_in(variant.get("initialStock"), 0.0, 1_000_000.0) else {
        return message(&format!("Stock inicial no válido para \"{label}\"."));
    };
    let id = match variant.get("id") {
        None => None,
        Some(id) => match int_in(Some(id), 1.0, MAX_SAFE_INTEGER) {
            Some(id) => Some(id),
            None => return message("Variante no válida."),
        },
    };

    Ok(VariantData {
        id,
        label,
        swatch,
        price: fixed_money((price * 100.0).round() / 100.0).map_err(|_| Invalid::Unexpected)?,
        initial_stock: initial_stock as i32,
    })
}

/// `/^[A-Z0-9-]{2,20}$/`.
fn is_product_code(code: &str) -> bool {
    (2..=20).contains(&code.len())
        && code
            .bytes()
            .all(|b| b.is_ascii_uppercase() || b.is_ascii_digit() || b == b'-')
}

/// `/^\/products\/[a-z0-9-]+\.png$/`.
fn is_product_image(image: &str) -> bool {
    image
        .strip_prefix("/products/")
        .and_then(|name| name.strip_suffix(".png"))
        .is_some_and(|name| {
            !name.is_empty()
                && name
                    .bytes()
                    .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
        })
}

/// `/^#[0-9a-f]{6}$/i`.
fn is_swatch(swatch: &str) -> bool {
    swatch.len() == 7
        && swatch
            .strip_prefix('#')
            .is_some_and(|hex| hex.bytes().all(|b| b.is_ascii_hexdigit()))
}

fn into_action_error(invalid: Invalid, fallback: &str) -> ActionError {
    match invalid {
        Invalid::Message(message) => ActionError::Invalid(message),
        Invalid::Unexpected => ActionError::Invalid(fallback.to_string()),
    }
}

fn message<T>(message: &str) -> Result<T, Invalid> {
    Err(Invalid::Message(message.to_string()))
}

fn invalid<T>(message: &str) -> Result<T, ActionError> {
    Err(ActionError::Invalid(message.to_string()))
}

use std::collections::HashMap;

use laravel::prelude::*;
use serde::Serialize;
use serde_json::json;

use crate::actions::inventory;
use crate::models::{Product, Variant};
use crate::support::json::{body, money};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProductJson {
    id: i32,
    code: String,
    name: String,
    brand: String,
    category: String,
    image: Option<String>,
    variant_type: String,
    discount: Option<i32>,
    rating: f64,
    reviews: i32,
    delivery: Option<String>,
    pack_size: i32,
    box_size: i32,
    variants: Vec<VariantJson>,
}

#[derive(Serialize)]
pub struct VariantJson {
    id: i32,
    label: String,
    swatch: Option<String>,
    price: f64,
    stock: i32,
}

pub async fn index() -> laravel::Result<Json<Vec<ProductJson>>> {
    let products = Product::query().order_by(Product::id.asc()).get().await?;
    let variants = Variant::query().order_by(Variant::id.asc()).get().await?;

    let mut variants_by_product: HashMap<i32, Vec<VariantJson>> = HashMap::new();
    for variant in variants {
        variants_by_product
            .entry(variant.product_id)
            .or_default()
            .push(VariantJson {
                id: variant.id,
                label: variant.label,
                swatch: variant.swatch,
                price: money(&variant.price),
                stock: variant.stock,
            });
    }

    let products = products
        .into_iter()
        .map(|product| ProductJson {
            variants: variants_by_product.remove(&product.id).unwrap_or_default(),
            id: product.id,
            code: product.code,
            name: product.name,
            brand: product.brand,
            category: product.category,
            image: product.image,
            variant_type: product.variant_type,
            discount: product.discount,
            rating: money(&product.rating),
            reviews: product.reviews,
            delivery: product.delivery,
            pack_size: product.pack_size,
            box_size: product.box_size,
        })
        .collect();

    Ok(Json(products))
}

pub async fn store(request: Request) -> Response {
    match inventory::create(&body(&request)).await {
        Ok(()) => Json(json!({ "ok": true })).into_response(),
        Err(error) => error.into_response(),
    }
}

pub async fn update(Params(id): Params<String>, request: Request) -> Response {
    match inventory::update(&id, &body(&request)).await {
        Ok(()) => Json(json!({ "ok": true })).into_response(),
        Err(error) => error.into_response(),
    }
}

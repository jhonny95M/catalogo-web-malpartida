use laravel::prelude::*;
use serde_json::json;

use crate::actions::catalog::{self, ProductJson};
use crate::actions::inventory;
use crate::support::json::body;

pub async fn index() -> laravel::Result<Json<Vec<ProductJson>>> {
    Ok(Json(catalog::products().await?))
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

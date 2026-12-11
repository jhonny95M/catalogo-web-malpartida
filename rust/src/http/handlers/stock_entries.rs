use laravel::prelude::*;
use serde_json::json;

use crate::actions::inventory;
use crate::support::json::body;

pub async fn store(request: Request) -> Response {
    match inventory::add_stock_entry(&body(&request)).await {
        Ok(()) => Json(json!({ "ok": true })).into_response(),
        Err(error) => error.into_response(),
    }
}

use laravel::prelude::*;
use serde_json::json;

use crate::actions::routes;
use crate::support::json::body;

pub async fn store(request: Request) -> Response {
    match routes::dispatch(&body(&request)).await {
        Ok(data) => Json(json!({ "ok": true, "data": data })).into_response(),
        Err(error) => error.into_response(),
    }
}

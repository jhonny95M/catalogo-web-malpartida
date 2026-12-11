use laravel::prelude::*;
use serde_json::json;

use crate::actions::sales;
use crate::support::json::body;

pub async fn store(request: Request) -> Response {
    match sales::register(&body(&request)).await {
        Ok(ticket) => Json(json!({ "ok": true, "ticket": ticket })).into_response(),
        Err(error) => error.into_response(),
    }
}

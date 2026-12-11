use laravel::numeric::Decimal;
use laravel::prelude::*;
use laravel::time::Timestamp;
use serde_json::json;

/// The API sends numeric columns as JSON numbers, like the Next.js and Angular servers do.
pub fn money(value: &Decimal) -> f64 {
    value.to_f64().unwrap_or_default()
}

/// Same shape as JavaScript's `Date#toISOString()`, for example `2026-12-02T15:04:05.123Z`.
pub fn iso_timestamp(value: &Timestamp) -> String {
    value.strftime("%Y-%m-%dT%H:%M:%S%.3fZ").to_string()
}

/// The error body every implementation of the shop API returns.
pub fn api_error(status: StatusCode, message: &str) -> Response {
    (status, Json(json!({ "ok": false, "error": message }))).into_response()
}

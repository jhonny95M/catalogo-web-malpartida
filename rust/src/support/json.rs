use laravel::http::{Next, middleware};
use laravel::numeric::Decimal;
use laravel::prelude::*;
use laravel::time::Timestamp;
use serde_json::{Value, json};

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

/// The request body as the Express reference sees it: `Null` unless it is a JSON object or array...
pub fn body(request: &Request) -> Value {
    if !is_json(request) {
        return Value::Null;
    }

    request
        .content()
        .and_then(|bytes| serde_json::from_slice(bytes).ok())
        .unwrap_or(Value::Null)
}

/// Answers malformed or non-object JSON bodies like `express.json()` in strict mode does.
#[middleware]
pub async fn reject_malformed_json(mut request: Request, next: Next) -> Response {
    if let Err(error) = request.load_input().await {
        return match error.status() {
            StatusCode::PAYLOAD_TOO_LARGE => api_error(StatusCode::PAYLOAD_TOO_LARGE, "Solicitud demasiado grande."),
            StatusCode::BAD_REQUEST => api_error(StatusCode::BAD_REQUEST, "Solicitud no válida."),
            _ => api_error(StatusCode::INTERNAL_SERVER_ERROR, "Error interno del servidor."),
        };
    }

    let starts_like_object_or_array = request
        .content()
        .and_then(|bytes| bytes.iter().find(|byte| !byte.is_ascii_whitespace()))
        .is_none_or(|first| matches!(first, b'{' | b'['));
    if is_json(&request) && !starts_like_object_or_array {
        return api_error(StatusCode::BAD_REQUEST, "Solicitud no válida.");
    }

    next.run(request).await
}

fn is_json(request: &Request) -> bool {
    let media_type = request
        .header("content-type")
        .and_then(|value| value.split(';').next())
        .unwrap_or_default()
        .trim()
        .to_ascii_lowercase();

    media_type == "application/json" || media_type.ends_with("+json")
}

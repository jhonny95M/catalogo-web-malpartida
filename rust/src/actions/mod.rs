pub mod active_route;
pub mod catalog;
pub mod dashboard;
pub mod inventory;
pub mod routes;
pub mod sales;

use laravel::prelude::*;

use crate::support::json::api_error;

pub const SALE_UNITS: [&str; 3] = ["Unidad", "Paquete", "Caja"];

/// Why an action did not complete, answered like the reference's `{ ok: false, error }` results.
#[derive(Debug)]
pub enum ActionError {
    Invalid(String),
    Internal,
}

impl IntoResponse for ActionError {
    fn into_response(self) -> Response {
        match self {
            Self::Invalid(message) => api_error(StatusCode::BAD_REQUEST, &message),
            Self::Internal => api_error(StatusCode::INTERNAL_SERVER_ERROR, "Error interno del servidor."),
        }
    }
}

/// A business rule failure raised inside a transaction so the transaction rolls back.
#[derive(Debug, thiserror::Error)]
#[error("{0}")]
struct Rejected(String);

fn reject<T>(message: impl Into<String>) -> laravel::Result<T> {
    Err(Rejected(message.into()).into())
}

/// Keeps a rejection's message, and hides any other failure behind the action's `fallback`.
fn settle<T>(result: laravel::Result<T>, fallback: &str) -> Result<T, ActionError> {
    result.map_err(|error| match error.downcast_ref::<Rejected>() {
        Some(Rejected(message)) => ActionError::Invalid(message.clone()),
        None => {
            tracing::error!(%error, "{fallback}");
            ActionError::Invalid(fallback.to_string())
        }
    })
}

/// How many base units one `unit` holds, like the reference's `unitFactor`.
fn unit_factor(pack_size: i32, box_size: i32, unit: &str) -> i32 {
    match unit {
        "Paquete" => pack_size,
        "Caja" => box_size,
        _ => 1,
    }
}

/// An id or quantity the reference accepted but PostgreSQL's `integer` columns would refuse...
fn to_i32(value: i64) -> laravel::Result<i32> {
    i32::try_from(value).map_err(|_| laravel::Error::msg(format!("{value} is out of range for an integer column")))
}

fn round_money(value: f64) -> f64 {
    (value * 100.0).round() / 100.0
}

/// `value.toFixed(2)` stored as a `numeric`.
fn fixed_money(value: f64) -> laravel::Result<laravel::numeric::Decimal> {
    Ok(format!("{value:.2}").parse()?)
}

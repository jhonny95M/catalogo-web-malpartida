use laravel::prelude::*;

use crate::http::handlers::{active_routes, products};
use crate::support::json::api_error;

pub fn routes(route: &mut Router) {
    route.get("/products", products::index);
    route.get("/routes/active", active_routes::show);

    route.fallback(async || api_error(StatusCode::NOT_FOUND, "Recurso no encontrado."));
}

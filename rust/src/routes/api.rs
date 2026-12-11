use laravel::prelude::*;

use crate::http::handlers::{active_routes, products, sales, stock_entries};
use crate::support::json::{api_error, reject_malformed_json};

pub fn routes(route: &mut Router) {
    route.get("/products", products::index);
    route.get("/routes/active", active_routes::show);

    route.middleware(reject_malformed_json).group(|route| {
        route.post("/sales", sales::store);
        route.post("/products", products::store);
        route.put("/products/{id}", products::update);
        route.post("/stock-entries", stock_entries::store);
    });

    route.fallback(async || api_error(StatusCode::NOT_FOUND, "Recurso no encontrado."));
}

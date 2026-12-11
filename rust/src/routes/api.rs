use laravel::prelude::*;

use crate::http::handlers::{active_routes, dashboard, products, route_closings, routes, sales, stock_entries};
use crate::support::json::{api_error, reject_malformed_json};

pub fn routes(route: &mut Router) {
    route.get("/products", products::index);
    route.get("/dashboard", dashboard::show);
    route.get("/routes/active", active_routes::show);

    route.middleware(reject_malformed_json).group(|route| {
        route.post("/sales", sales::store);
        route.post("/products", products::store);
        route.put("/products/{id}", products::update);
        route.post("/stock-entries", stock_entries::store);
        route.post("/routes", routes::store);
        route.post("/routes/close", route_closings::store);
    });

    // A write route makes other methods on its path answer 405; the shop API answers
    // every unknown method/path pair with its JSON 404, like the Node servers.
    for path in ["/sales", "/stock-entries", "/routes", "/routes/close"] {
        route.get(path, not_found);
        route.put(path, not_found);
        route.patch(path, not_found);
        route.delete(path, not_found);
    }
    route.put("/products", not_found);
    route.patch("/products", not_found);
    route.delete("/products", not_found);
    route.get("/products/{id}", not_found);
    route.post("/products/{id}", not_found);
    route.patch("/products/{id}", not_found);
    route.delete("/products/{id}", not_found);

    route.fallback(not_found);
}

async fn not_found() -> Response {
    api_error(StatusCode::NOT_FOUND, "Recurso no encontrado.")
}

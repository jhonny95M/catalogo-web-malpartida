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

    // Any registered route makes the other methods on its path answer the framework 405;
    // the shop API answers every unknown method/path pair with its JSON 404, like the Node servers.
    for (path, used) in [
        ("/products", &["GET", "POST"][..]),
        ("/products/{id}", &["PUT"]),
        ("/dashboard", &["GET"]),
        ("/routes/active", &["GET"]),
        ("/sales", &["POST"]),
        ("/stock-entries", &["POST"]),
        ("/routes", &["POST"]),
        ("/routes/close", &["POST"]),
    ] {
        not_found_for_other_methods(route, path, used);
    }

    route.fallback(not_found);
}

fn not_found_for_other_methods(route: &mut Router, path: &'static str, used: &[&str]) {
    let unused = |method: &str| !used.contains(&method);
    if unused("GET") {
        route.get(path, not_found);
    }
    if unused("POST") {
        route.post(path, not_found);
    }
    if unused("PUT") {
        route.put(path, not_found);
    }
    if unused("PATCH") {
        route.patch(path, not_found);
    }
    if unused("DELETE") {
        route.delete(path, not_found);
    }
}

async fn not_found() -> Response {
    api_error(StatusCode::NOT_FOUND, "Recurso no encontrado.")
}

use laravel::prelude::*;

use crate::http::handlers::{catalog, dashboard_page, inventory_page, pos_page, quotes, street_route_page};

pub fn routes(route: &mut Router) {
    route.get("/", catalog::index);
    route.get("/carrito", quotes::index);
    route.get("/pos", pos_page::index);
    route.get("/inventario", inventory_page::index);
    route.get("/ruta", street_route_page::index);
    route.get("/dashboard", dashboard_page::index);

    route.fallback(async || laravel::abort(404));
}

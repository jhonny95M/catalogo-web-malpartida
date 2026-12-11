use laravel::prelude::*;

use crate::http::handlers::{catalog, quotes};

pub fn routes(route: &mut Router) {
    route.get("/", catalog::index);
    route.get("/carrito", quotes::index);

    route.fallback(async || laravel::abort(404));
}

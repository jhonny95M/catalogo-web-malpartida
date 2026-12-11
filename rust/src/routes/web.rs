use laravel::prelude::*;

use crate::http::handlers::catalog;

pub fn routes(route: &mut Router) {
    route.get("/", catalog::index);

    route.fallback(async || laravel::abort(404));
}

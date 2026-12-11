use laravel::head::{self, Head};
use laravel::inertia::{self, Page, props};

use crate::actions::{active_route::active_route, catalog};

pub async fn index() -> laravel::Result<Page> {
    head::merge(Head::new().exact_title("Control de Ventas de Calle y Ruta — Inv. Malpartida"));

    let products = catalog::products().await?;
    let active_route = active_route().await?;
    Ok(inertia::render(
        "StreetRoute/Index",
        props! { products, "activeRoute" => active_route },
    ))
}

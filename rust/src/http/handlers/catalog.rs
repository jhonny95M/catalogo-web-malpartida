use laravel::head::{self, Head};
use laravel::inertia::{self, Page, props};

use crate::actions::catalog;

pub async fn index() -> laravel::Result<Page> {
    head::merge(
        Head::new().exact_title("Inversiones Malpartida — Mercería, Librería y Licores en San Martín de Pangoa"),
    );

    let products = catalog::products().await?;
    Ok(inertia::render("Catalog/Index", props! { products }))
}

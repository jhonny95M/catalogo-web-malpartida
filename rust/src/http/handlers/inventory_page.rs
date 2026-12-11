use laravel::head::{self, Head};
use laravel::inertia::{self, Page, props};

use crate::actions::catalog;

pub async fn index() -> laravel::Result<Page> {
    head::merge(Head::new().exact_title("Inventario y stock — Inv. Malpartida"));

    let products = catalog::products().await?;
    Ok(inertia::render("Inventory/Index", props! { products }))
}

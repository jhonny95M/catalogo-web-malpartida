use laravel::head::{self, Head};
use laravel::inertia::{self, Page, props};

pub async fn index() -> Page {
    head::merge(
        Head::new().exact_title("Inversiones Malpartida — Mercería, Librería y Licores en San Martín de Pangoa"),
    );

    inertia::render("Catalog/Index", props! {})
}

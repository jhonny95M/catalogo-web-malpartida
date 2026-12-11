use laravel::testing::prelude::*;

#[laravel::test]
async fn the_catalog_page_renders_with_its_title(app: Application) {
    let response = app.get("/").await;

    response
        .assert_ok()
        .assert_inertia()
        .component("Catalog/Index");
    response
        .assert_head()
        .title("Inversiones Malpartida — Mercería, Librería y Licores en San Martín de Pangoa");
}

#[laravel::test]
async fn unknown_pages_render_not_found(app: Application) {
    app.get("/no-existe").await.assert_not_found();
}

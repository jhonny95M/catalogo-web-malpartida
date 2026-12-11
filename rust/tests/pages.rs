use app::models::{Product, Variant};
use laravel::model::create;
use laravel::testing::prelude::*;

async fn create_thread() -> laravel::Result<(Product, Variant)> {
    let thread = create!(Product {
        code: "MER-001",
        name: "Hilo de coser",
        brand: "Gütermann",
        category: "Mercería",
        image: Some("/products/hilo.png".to_string()),
        variant_type: "Color",
        discount: Some(10),
        rating: "4.5".parse::<laravel::numeric::Decimal>()?,
        reviews: 12,
        delivery: Some("Delivery hoy".to_string()),
        pack_size: 12,
        box_size: 144,
    })
    .await?;
    let red = create!(Variant {
        product_id: thread.id,
        label: "Rojo",
        swatch: Some("#ff0000".to_string()),
        price: "2.50".parse::<laravel::numeric::Decimal>()?,
        stock: 40
    })
    .await?;
    Ok((thread, red))
}

#[laravel::test]
async fn the_catalog_page_renders_with_its_title(app: Application) {
    let response = app.get("/").await;

    response.assert_ok().assert_inertia().component("Catalog/Index");
    response
        .assert_head()
        .title("Inversiones Malpartida — Mercería, Librería y Licores en San Martín de Pangoa");
}

#[laravel::test]
async fn the_catalog_page_receives_the_products_like_the_api(app: Application) -> laravel::Result<()> {
    let (thread, red) = create_thread().await?;

    app.get("/").await.assert_ok().assert_inertia().component("Catalog/Index").equals(
        "products",
        json!([{
            "id": thread.id, "code": "MER-001", "name": "Hilo de coser", "brand": "Gütermann",
            "category": "Mercería", "image": "/products/hilo.png", "variantType": "Color",
            "discount": 10, "rating": 4.5, "reviews": 12, "delivery": "Delivery hoy", "packSize": 12, "boxSize": 144,
            "variants": [{ "id": red.id, "label": "Rojo", "swatch": "#ff0000", "price": 2.5, "stock": 40 }],
        }]),
    );
    Ok(())
}

#[laravel::test]
async fn the_catalog_page_receives_an_empty_product_list(app: Application) {
    app.get("/").await.assert_ok().assert_inertia().has_count("products", 0);
}

#[laravel::test]
async fn the_quote_page_renders_with_its_title_and_products(app: Application) -> laravel::Result<()> {
    let (thread, red) = create_thread().await?;

    let response = app.get("/carrito").await;

    response
        .assert_ok()
        .assert_inertia()
        .component("Quote/Index")
        .has_count("products", 1)
        .equals("products.0.id", thread.id)
        .equals("products.0.variants.0.id", red.id);
    response.assert_head().title("Cotizador y carrito — Inv. Malpartida");
    Ok(())
}

#[laravel::test]
async fn unknown_pages_render_not_found(app: Application) {
    app.get("/no-existe").await.assert_not_found();
}

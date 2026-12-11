use app::models::{Product, Variant};
use laravel::model::create;
use laravel::testing::prelude::*;

async fn create_rum() -> laravel::Result<(Product, Variant)> {
    let rum = create!(Product {
        code: "LIC-001",
        name: "Ron Cartavio",
        brand: "Cartavio",
        category: "Licores",
        image: Some("/products/ron.png".to_string()),
        variant_type: "Tamaño",
        discount: None,
        rating: "4.2".parse::<laravel::numeric::Decimal>()?,
        reviews: 3,
        delivery: None,
        pack_size: 1,
        box_size: 12,
    })
    .await?;
    let bottle = create!(Variant {
        product_id: rum.id,
        label: "750 ml",
        swatch: None,
        price: "28.00".parse::<laravel::numeric::Decimal>()?,
        stock: 5
    })
    .await?;
    Ok((rum, bottle))
}

fn rum_json(rum: &Product, bottle: &Variant) -> serde_json::Value {
    json!([{
        "id": rum.id, "code": "LIC-001", "name": "Ron Cartavio", "brand": "Cartavio",
        "category": "Licores", "image": "/products/ron.png", "variantType": "Tamaño",
        "discount": null, "rating": 4.2, "reviews": 3, "delivery": null, "packSize": 1, "boxSize": 12,
        "variants": [{ "id": bottle.id, "label": "750 ml", "swatch": null, "price": 28.0, "stock": 5 }],
    }])
}

#[laravel::test]
async fn the_pos_page_renders_with_its_title_and_products(app: Application) -> laravel::Result<()> {
    let (rum, bottle) = create_rum().await?;

    let response = app.get("/pos").await;

    response
        .assert_ok()
        .assert_inertia()
        .component("Pos/Index")
        .equals("products", rum_json(&rum, &bottle));
    response.assert_head().title("POS · Ventas mostrador — Inv. Malpartida");
    Ok(())
}

#[laravel::test]
async fn the_pos_page_receives_an_empty_product_list(app: Application) {
    app.get("/pos")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Pos/Index")
        .has_count("products", 0);
}

#[laravel::test]
async fn the_inventory_page_renders_with_its_title_and_products(app: Application) -> laravel::Result<()> {
    let (rum, bottle) = create_rum().await?;

    let response = app.get("/inventario").await;

    response
        .assert_ok()
        .assert_inertia()
        .component("Inventory/Index")
        .equals("products", rum_json(&rum, &bottle));
    response.assert_head().title("Inventario y stock — Inv. Malpartida");
    Ok(())
}

#[laravel::test]
async fn the_inventory_page_receives_an_empty_product_list(app: Application) {
    app.get("/inventario")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Inventory/Index")
        .has_count("products", 0);
}

use app::models::{Product, RouteItem, ShopRoute, Variant};
use laravel::model::create;
use laravel::testing::prelude::*;

#[laravel::test]
async fn products_are_listed_with_their_variants_in_id_order(app: Application) -> laravel::Result<()> {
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
        delivery: Some("Hoy".to_string()),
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
    let blue = create!(Variant {
        product_id: thread.id,
        label: "Azul",
        swatch: None::<String>,
        price: "3".parse::<laravel::numeric::Decimal>()?,
        stock: 0
    })
    .await?;
    let candle = create!(Product {
        code: "VAR-001",
        name: "Velas",
        brand: "Luz",
        category: "Varios",
        image: None::<String>,
        variant_type: "Tamaño",
        discount: None::<i32>,
        rating: "0".parse::<laravel::numeric::Decimal>()?,
        reviews: 0,
        delivery: None::<String>,
        pack_size: 1,
        box_size: 1,
    })
    .await?;

    app.get("/api/products").await.assert_ok().assert_exact_json(json!([
        {
            "id": thread.id, "code": "MER-001", "name": "Hilo de coser", "brand": "Gütermann",
            "category": "Mercería", "image": "/products/hilo.png", "variantType": "Color",
            "discount": 10, "rating": 4.5, "reviews": 12, "delivery": "Hoy", "packSize": 12, "boxSize": 144,
            "variants": [
                { "id": red.id, "label": "Rojo", "swatch": "#ff0000", "price": 2.5, "stock": 40 },
                { "id": blue.id, "label": "Azul", "swatch": null, "price": 3.0, "stock": 0 },
            ],
        },
        {
            "id": candle.id, "code": "VAR-001", "name": "Velas", "brand": "Luz", "category": "Varios",
            "image": null, "variantType": "Tamaño", "discount": null, "rating": 0.0, "reviews": 0,
            "delivery": null, "packSize": 1, "boxSize": 1, "variants": [],
        },
    ]));

    Ok(())
}

#[laravel::test]
async fn there_is_no_active_route_by_default(app: Application) {
    app.get("/api/routes/active")
        .await
        .assert_ok()
        .assert_exact_json(json!(null));
}

#[laravel::test]
async fn the_latest_active_route_is_returned_with_its_items(app: Application) -> laravel::Result<()> {
    let closed = create!(ShopRoute {
        name: "Ruta cerrada",
        status: "closed",
        created_at: "2026-12-01T10:00:00Z".parse::<laravel::time::Timestamp>()?
    })
    .await?;
    let active = create!(ShopRoute {
        name: "Ruta Sur",
        status: "active",
        created_at: "2026-12-02T15:04:05.123Z".parse::<laravel::time::Timestamp>()?
    })
    .await?;
    let item = create!(RouteItem {
        route_id: active.id,
        variant_id: 7,
        product_name: "Hilo de coser",
        variant_label: "Rojo",
        unit_price: "2.50".parse::<laravel::numeric::Decimal>()?,
        quantity_out: 24,
    })
    .await?;
    create!(RouteItem {
        route_id: closed.id,
        variant_id: 7,
        product_name: "Hilo de coser",
        variant_label: "Rojo",
        unit_price: "2.50".parse::<laravel::numeric::Decimal>()?,
        quantity_out: 3,
    })
    .await?;

    app.get("/api/routes/active").await.assert_ok().assert_exact_json(json!({
        "id": active.id,
        "name": "Ruta Sur",
        "createdAt": "2026-12-02T15:04:05.123Z",
        "items": [
            { "id": item.id, "variantId": 7, "productName": "Hilo de coser", "variantLabel": "Rojo", "unitPrice": 2.5, "quantityOut": 24 },
        ],
    }));

    Ok(())
}

#[laravel::test]
async fn unknown_api_resources_return_a_json_not_found(app: Application) {
    app.get("/api/no-existe")
        .await
        .assert_not_found()
        .assert_exact_json(json!({ "ok": false, "error": "Recurso no encontrado." }));
}

#[laravel::test]
async fn wrong_methods_on_api_paths_return_the_json_not_found(app: Application) {
    let not_found = json!({ "ok": false, "error": "Recurso no encontrado." });
    for path in [
        "/api/sales",
        "/api/stock-entries",
        "/api/products/1",
        "/api/routes",
        "/api/routes/close",
    ] {
        app.get(path)
            .await
            .assert_not_found()
            .assert_exact_json(not_found.clone());
    }
    app.delete("/api/products/1")
        .await
        .assert_not_found()
        .assert_exact_json(not_found.clone());
    app.patch("/api/products/1")
        .await
        .assert_not_found()
        .assert_exact_json(not_found);
}

#[laravel::test]
async fn wrong_methods_on_read_only_api_paths_return_the_json_not_found(app: Application) {
    let not_found = json!({ "ok": false, "error": "Recurso no encontrado." });
    for path in ["/api/dashboard", "/api/routes/active"] {
        app.post(path)
            .json(json!({}))
            .await
            .assert_not_found()
            .assert_exact_json(not_found.clone());
        app.delete(path)
            .await
            .assert_not_found()
            .assert_exact_json(not_found.clone());
    }
}

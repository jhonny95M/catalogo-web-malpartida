use app::models::{Product, RouteItem, ShopRoute, Variant};
use laravel::model::create;
use laravel::numeric::Decimal;
use laravel::testing::prelude::*;
use laravel::time::Timestamp;

fn at(time: &str) -> Timestamp {
    time.parse().expect("timestamp")
}

fn money(value: &str) -> Decimal {
    value.parse().expect("decimal")
}

async fn create_rum() -> laravel::Result<(Product, Variant)> {
    let rum = create!(Product {
        code: "LIC-001",
        name: "Ron Cartavio",
        brand: "Cartavio",
        category: "Licores",
        image: Some("/products/ron.png".to_string()),
        variant_type: "Tamaño",
        discount: None,
        rating: money("4.2"),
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
        price: money("28.00"),
        stock: 5
    })
    .await?;
    Ok((rum, bottle))
}

#[laravel::test]
async fn the_street_route_page_renders_with_its_title_and_no_active_route(app: Application) -> laravel::Result<()> {
    let (rum, bottle) = create_rum().await?;

    let response = app.get("/ruta").await;

    response
        .assert_ok()
        .assert_inertia()
        .component("StreetRoute/Index")
        .has_count("products", 1)
        .equals("products.0.id", rum.id)
        .equals("products.0.variants.0.id", bottle.id)
        .equals("activeRoute", serde_json::Value::Null);
    response
        .assert_head()
        .title("Control de Ventas de Calle y Ruta — Inv. Malpartida");
    Ok(())
}

#[laravel::test]
async fn the_street_route_page_receives_the_active_route_like_the_api(app: Application) -> laravel::Result<()> {
    let (_, bottle) = create_rum().await?;
    let route = create!(ShopRoute {
        name: "Ruta Belén",
        status: "active",
        created_at: at("2026-12-02T15:04:05.123Z")
    })
    .await?;
    let item = create!(RouteItem {
        route_id: route.id,
        variant_id: bottle.id,
        product_name: "Ron Cartavio",
        variant_label: "750 ml",
        unit_price: money("28.00"),
        quantity_out: 4,
    })
    .await?;

    let expected = json!({
        "id": route.id,
        "name": "Ruta Belén",
        "createdAt": "2026-12-02T15:04:05.123Z",
        "items": [{
            "id": item.id, "variantId": bottle.id, "productName": "Ron Cartavio",
            "variantLabel": "750 ml", "unitPrice": 28.0, "quantityOut": 4,
        }],
    });

    app.get("/ruta")
        .await
        .assert_ok()
        .assert_inertia()
        .component("StreetRoute/Index")
        .equals("activeRoute", &expected);
    app.get("/api/routes/active")
        .await
        .assert_ok()
        .assert_exact_json(expected);
    Ok(())
}

#[laravel::test]
async fn the_dashboard_page_renders_the_current_week_by_default(app: Application) {
    app.travel_to(at("2026-12-10T15:00:00Z"));

    let response = app.get("/dashboard").await;

    response
        .assert_ok()
        .assert_inertia()
        .component("Dashboard/Index")
        .equals(
            "range",
            json!({ "key": "week", "from": "2026-12-07", "to": "2026-12-13", "bucket": "day" }),
        )
        .has_count("data.series", 7)
        .equals(
            "data.summary",
            json!({ "tickets": 0, "total": 0.0, "cash": 0.0, "yape": 0.0 }),
        )
        .missing("products");
    response.assert_head().title("Dashboard de ventas — Inv. Malpartida");
}

#[laravel::test]
async fn the_dashboard_page_receives_the_same_range_and_data_as_the_api(app: Application) -> laravel::Result<()> {
    app.travel_to(at("2026-12-10T15:00:00Z"));
    create_rum().await?;

    for query in [
        "?range=month",
        "?range=custom&from=2026-12-01&to=2026-12-05",
        "?range=custom&from=bad",
    ] {
        let api = app.get(format!("/api/dashboard{query}")).await.assert_ok().json();

        let response = app.get(format!("/dashboard{query}")).await;
        response
            .assert_ok()
            .assert_inertia()
            .component("Dashboard/Index")
            .equals("range", &api["range"])
            .equals("data", &api["data"]);
        response.assert_head().title("Dashboard de ventas — Inv. Malpartida");
    }

    app.get("/dashboard?range=month").await.assert_inertia().equals(
        "range",
        json!({ "key": "month", "from": "2026-12-01", "to": "2026-12-31", "bucket": "week" }),
    );
    Ok(())
}

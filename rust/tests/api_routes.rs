use app::models::{Product, RouteItem, Sale, SaleItem, ShopRoute, Variant};
use laravel::model::create;
use laravel::numeric::Decimal;
use laravel::testing::prelude::*;
use laravel::time::Timestamp;
use serde_json::Value;

async fn product(code: &str, name: &str) -> laravel::Result<Product> {
    create!(Product {
        code,
        name,
        brand: "Marca",
        category: "Licores",
    })
    .await
}

async fn variant(product: &Product, label: &str, price: &str, stock: i32) -> laravel::Result<Variant> {
    create!(Variant {
        product_id: product.id,
        label,
        price: price.parse::<Decimal>()?,
        stock,
    })
    .await
}

async fn stock_of(variant: &Variant) -> laravel::Result<i32> {
    Ok(Variant::find(variant.id).await?.expect("variant").stock)
}

async fn active_route(name: &str) -> laravel::Result<ShopRoute> {
    create!(ShopRoute { name }).await
}

async fn route_item(
    route: &ShopRoute,
    variant: &Variant,
    name: &str,
    price: &str,
    out: i32,
) -> laravel::Result<RouteItem> {
    create!(RouteItem {
        route_id: route.id,
        variant_id: variant.id,
        product_name: name,
        variant_label: &variant.label,
        unit_price: price.parse::<Decimal>()?,
        quantity_out: out,
    })
    .await
}

async fn route_items(route_id: i32) -> laravel::Result<Vec<RouteItem>> {
    RouteItem::query()
        .filter(RouteItem::route_id.eq(route_id))
        .order_by(RouteItem::id.asc())
        .get()
        .await
}

fn decimal(value: &Option<Decimal>) -> Option<String> {
    value.as_ref().map(ToString::to_string)
}

// POST /api/routes

#[laravel::test]
async fn a_route_is_dispatched_with_merged_lines_and_stock_leaves_the_shop(app: Application) -> laravel::Result<()> {
    let beer = product("LIC-001", "Cerveza").await?;
    let can = variant(&beer, "Lata", "4.50", 100).await?;
    let rum = product("LIC-002", "Ron").await?;
    let bottle = variant(&rum, "750 ml", "32", 10).await?;

    let response = app
        .post("/api/routes")
        .json(json!({
            "name": "   Ruta Norte con un nombre muy largo que supera los sesenta caracteres permitidos   ",
            "lines": [
                { "variantId": bottle.id, "quantity": 2 },
                { "variantId": can.id, "quantity": 24 },
                { "variantId": bottle.id, "quantity": 1 },
            ],
        }))
        .await;

    let route_id = response.json()["data"]["routeId"].as_i64().expect("route id") as i32;
    response
        .assert_ok()
        .assert_exact_json(json!({ "ok": true, "data": { "routeId": route_id } }));

    let route = ShopRoute::find(route_id).await?.expect("stored route");
    assert_eq!(
        route.name,
        "Ruta Norte con un nombre muy largo que supera los sesenta ca"
    );
    assert_eq!(route.status, "active");
    assert_eq!(route.sale_id, None);
    assert_eq!(route.total, None);
    assert_eq!(route.closed_at, None);

    let stored: Vec<_> = route_items(route_id)
        .await?
        .into_iter()
        .map(|item| {
            (
                item.variant_id,
                item.product_name,
                item.variant_label,
                item.unit_price.to_string(),
                item.quantity_out,
                item.quantity_returned,
            )
        })
        .collect();
    assert_eq!(
        stored,
        vec![
            (can.id, "Cerveza".into(), "Lata".into(), "4.50".into(), 24, None),
            (bottle.id, "Ron".into(), "750 ml".into(), "32".into(), 3, None),
        ]
    );
    assert_eq!(stock_of(&can).await?, 76);
    assert_eq!(stock_of(&bottle).await?, 7);

    Ok(())
}

#[laravel::test]
async fn a_route_without_a_name_is_named_after_the_lima_date(app: Application) -> laravel::Result<()> {
    // 03:00 UTC on January 6th is still January 5th in Lima.
    app.travel_to("2026-01-06T03:00:00Z".parse::<Timestamp>()?);
    let beer = product("LIC-001", "Cerveza").await?;
    let can = variant(&beer, "Lata", "4.50", 10).await?;

    let response = app
        .post("/api/routes")
        .json(json!({ "name": "   ", "lines": [{ "variantId": can.id, "quantity": 1 }] }))
        .await;
    response.assert_ok();

    let route_id = response.json()["data"]["routeId"].as_i64().expect("route id") as i32;
    assert_eq!(ShopRoute::find(route_id).await?.expect("route").name, "Ruta 5/1/2026");

    Ok(())
}

#[laravel::test]
async fn invalid_dispatches_are_rejected_with_the_reference_messages(app: Application) -> laravel::Result<()> {
    let beer = product("LIC-001", "Cerveza").await?;
    let can = variant(&beer, "Lata", "4.50", 100).await?;
    let line = |quantity: Value| json!({ "variantId": can.id, "quantity": quantity });
    let too_many: Vec<Value> = (0..201).map(|_| line(json!(1))).collect();

    let cases = [
        (json!({}), "Agrega al menos un producto."),
        (json!({ "name": "Ruta", "lines": [] }), "Agrega al menos un producto."),
        (json!({ "lines": "x" }), "Agrega al menos un producto."),
        (json!([1]), "Agrega al menos un producto."),
        (json!({ "lines": too_many }), "Demasiados productos en una sola ruta."),
        (
            json!({ "lines": [{ "variantId": 0, "quantity": 1 }] }),
            "Producto no válido.",
        ),
        (
            json!({ "lines": [{ "variantId": "1", "quantity": 1 }] }),
            "Producto no válido.",
        ),
        (json!({ "lines": [5] }), "Producto no válido."),
        (
            json!({ "lines": [line(json!(0))] }),
            "Las cantidades deben ser enteros positivos.",
        ),
        (
            json!({ "lines": [line(json!(5001))] }),
            "Las cantidades deben ser enteros positivos.",
        ),
        (
            json!({ "lines": [line(json!(1.5))] }),
            "Las cantidades deben ser enteros positivos.",
        ),
        (
            json!({ "lines": [{ "variantId": can.id + 1000, "quantity": 1 }] }),
            "Algún producto ya no está disponible.",
        ),
        (
            json!({ "lines": [line(json!(60)), line(json!(41))] }),
            "Stock insuficiente: Cerveza (Lata). Disponible: 100 u.",
        ),
    ];

    for (body, message) in cases {
        app.post("/api/routes")
            .json(body.clone())
            .await
            .assert_bad_request()
            .assert_exact_json(json!({ "ok": false, "error": message }));
    }

    app.assert_database_empty("routes").await;
    app.assert_database_empty("route_items").await;
    assert_eq!(stock_of(&can).await?, 100);

    Ok(())
}

#[laravel::test]
async fn a_second_route_is_rejected_while_one_is_active(app: Application) -> laravel::Result<()> {
    let beer = product("LIC-001", "Cerveza").await?;
    let can = variant(&beer, "Lata", "4.50", 100).await?;
    active_route("Ruta Sur").await?;

    app.post("/api/routes")
        .json(json!({ "lines": [{ "variantId": can.id, "quantity": 1 }] }))
        .await
        .assert_bad_request()
        .assert_exact_json(json!({ "ok": false, "error": "Ya hay una ruta activa. Ciérrala antes de iniciar otra." }));

    app.assert_database_count("routes", 1).await;
    app.assert_database_empty("route_items").await;
    assert_eq!(stock_of(&can).await?, 100);

    Ok(())
}

#[laravel::test]
async fn a_dispatch_rejected_on_a_later_line_leaves_no_trace(app: Application) -> laravel::Result<()> {
    let beer = product("LIC-001", "Cerveza").await?;
    let can = variant(&beer, "Lata", "4.50", 100).await?;
    let rum = product("LIC-002", "Ron").await?;
    let bottle = variant(&rum, "750 ml", "32", 2).await?;

    app.post("/api/routes")
        .json(json!({ "lines": [{ "variantId": can.id, "quantity": 10 }, { "variantId": bottle.id, "quantity": 3 }] }))
        .await
        .assert_bad_request()
        .assert_exact_json(json!({ "ok": false, "error": "Stock insuficiente: Ron (750 ml). Disponible: 2 u." }));

    app.assert_database_empty("routes").await;
    assert_eq!(stock_of(&can).await?, 100);
    assert_eq!(stock_of(&bottle).await?, 2);

    Ok(())
}

#[laravel::test]
async fn a_null_route_line_is_an_internal_error(app: Application) {
    app.post("/api/routes")
        .json(json!({ "lines": [null] }))
        .await
        .assert_status(500)
        .assert_exact_json(json!({ "ok": false, "error": "Error interno del servidor." }));
}

#[laravel::test]
async fn malformed_json_is_a_bad_request_on_both_route_endpoints(app: Application) {
    for uri in ["/api/routes", "/api/routes/close"] {
        for body in ["{\"lines\": [", "\"text\"", "7"] {
            app.post(uri)
                .header("content-type", "application/json")
                .body(body)
                .await
                .assert_bad_request()
                .assert_exact_json(json!({ "ok": false, "error": "Solicitud no válida." }));
        }
    }
}

// POST /api/routes/close

#[laravel::test]
async fn closing_a_route_records_the_sale_returns_and_payment_split(app: Application) -> laravel::Result<()> {
    app.travel_to("2026-12-10T15:00:00Z".parse::<Timestamp>()?);
    let beer = product("LIC-001", "Cerveza").await?;
    let can = variant(&beer, "Lata", "4.50", 76).await?;
    let rum = product("LIC-002", "Ron").await?;
    let bottle = variant(&rum, "750 ml", "32", 7).await?;
    let route = active_route("Ruta Norte").await?;
    let cans = route_item(&route, &can, "Cerveza", "4.50", 24).await?;
    let bottles = route_item(&route, &bottle, "Ron", "32.00", 3).await?;

    let response = app
        .post("/api/routes/close")
        .json(json!({
            "routeId": route.id,
            "collectedTotal": 140.004,
            "cashAmount": 100,
            "yapeAmount": 40,
            "returns": [
                { "itemId": cans.id, "returned": 1 },
                { "itemId": bottles.id, "returned": 1 },
                { "itemId": cans.id, "returned": 4 },
            ],
        }))
        .await;

    let sale_id = response.json()["data"]["saleId"].as_i64().expect("sale id") as i32;
    response.assert_ok().assert_exact_json(json!({
        "ok": true,
        "data": {
            "routeId": route.id,
            "saleId": sale_id,
            "total": 140.0,
            "systemTotal": 154.0,
            "cashAmount": 100.0,
            "yapeAmount": 40.0,
            "unitsSold": 22,
            "unitsReturned": 5,
            "paymentMethod": "Mixto",
        },
    }));

    let closed = ShopRoute::find(route.id).await?.expect("route");
    assert_eq!(closed.status, "closed");
    assert_eq!(closed.payment_method.as_deref(), Some("Mixto"));
    assert_eq!(closed.sale_id, Some(sale_id));
    assert_eq!(decimal(&closed.total).as_deref(), Some("140.00"));
    assert_eq!(decimal(&closed.system_total).as_deref(), Some("154.00"));
    assert_eq!(decimal(&closed.cash_amount).as_deref(), Some("100.00"));
    assert_eq!(decimal(&closed.yape_amount).as_deref(), Some("40.00"));
    assert_eq!(closed.closed_at, Some("2026-12-10T15:00:00Z".parse::<Timestamp>()?));

    let returned: Vec<_> = route_items(route.id)
        .await?
        .into_iter()
        .map(|i| i.quantity_returned)
        .collect();
    assert_eq!(returned, vec![Some(4), Some(1)]);
    assert_eq!(stock_of(&can).await?, 80);
    assert_eq!(stock_of(&bottle).await?, 8);

    let sale = Sale::find(sale_id).await?.expect("sale");
    assert_eq!(sale.customer_name.as_deref(), Some("Ruta Norte"));
    assert_eq!(sale.customer_doc, None);
    assert_eq!(sale.payment_method, "Mixto");
    assert_eq!(sale.total.to_string(), "140.00");

    let items: Vec<_> = SaleItem::query()
        .filter(SaleItem::sale_id.eq(sale_id))
        .order_by(SaleItem::id.asc())
        .get()
        .await?
        .into_iter()
        .map(|i| {
            (
                i.variant_id,
                i.product_name,
                i.variant_label,
                i.unit,
                i.quantity,
                i.base_units,
                i.unit_price.to_string(),
                i.subtotal.to_string(),
            )
        })
        .collect();
    assert_eq!(
        items,
        vec![
            (
                can.id,
                "Cerveza".into(),
                "Lata".into(),
                "Unidad".into(),
                20,
                20,
                "4.50".into(),
                "90.00".into()
            ),
            (
                bottle.id,
                "Ron".into(),
                "750 ml".into(),
                "Unidad".into(),
                2,
                2,
                "32.00".into(),
                "64.00".into()
            ),
        ]
    );

    Ok(())
}

#[laravel::test]
async fn the_payment_method_follows_the_payment_split(app: Application) -> laravel::Result<()> {
    let beer = product("LIC-001", "Cerveza").await?;
    let can = variant(&beer, "Lata", "4.50", 0).await?;

    for (cash, yape, method) in [(0.0, 9.0, "Yape/Plin"), (9.0, 0.0, "Efectivo")] {
        let route = active_route("Ruta").await?;
        route_item(&route, &can, "Cerveza", "4.50", 2).await?;

        app.post("/api/routes/close")
            .json(json!({ "routeId": route.id, "collectedTotal": 9, "cashAmount": cash, "yapeAmount": yape, "returns": [] }))
            .await
            .assert_ok()
            .assert_json(json!({ "ok": true, "data": { "paymentMethod": method, "unitsSold": 2, "unitsReturned": 0 } }));
        assert_eq!(
            ShopRoute::find(route.id)
                .await?
                .expect("route")
                .payment_method
                .as_deref(),
            Some(method)
        );
    }
    app.assert_database_count("sales", 2).await;
    assert_eq!(stock_of(&can).await?, 0);

    Ok(())
}

#[laravel::test]
async fn a_route_with_everything_returned_closes_without_a_sale(app: Application) -> laravel::Result<()> {
    let beer = product("LIC-001", "Cerveza").await?;
    let can = variant(&beer, "Lata", "4.50", 0).await?;
    let route = active_route("Ruta Norte").await?;
    let cans = route_item(&route, &can, "Cerveza", "4.50", 6).await?;

    app.post("/api/routes/close")
        .json(json!({
            "routeId": route.id, "collectedTotal": 0, "cashAmount": 0, "yapeAmount": 0,
            "returns": [{ "itemId": cans.id, "returned": 6 }],
        }))
        .await
        .assert_ok()
        .assert_exact_json(json!({
            "ok": true,
            "data": {
                "routeId": route.id, "saleId": null, "total": 0.0, "systemTotal": 0.0, "cashAmount": 0.0,
                "yapeAmount": 0.0, "unitsSold": 0, "unitsReturned": 6, "paymentMethod": "Efectivo",
            },
        }));

    let closed = ShopRoute::find(route.id).await?.expect("route");
    assert_eq!(closed.status, "closed");
    assert_eq!(closed.sale_id, None);
    assert_eq!(decimal(&closed.system_total).as_deref(), Some("0.00"));
    app.assert_database_empty("sales").await;
    assert_eq!(stock_of(&can).await?, 6);

    Ok(())
}

#[laravel::test]
async fn charging_for_a_route_with_nothing_sold_rolls_everything_back(app: Application) -> laravel::Result<()> {
    let beer = product("LIC-001", "Cerveza").await?;
    let can = variant(&beer, "Lata", "4.50", 0).await?;
    let route = active_route("Ruta Norte").await?;
    let cans = route_item(&route, &can, "Cerveza", "4.50", 6).await?;

    app.post("/api/routes/close")
        .json(json!({
            "routeId": route.id, "collectedTotal": 5, "cashAmount": 5, "yapeAmount": 0,
            "returns": [{ "itemId": cans.id, "returned": 6 }],
        }))
        .await
        .assert_bad_request()
        .assert_exact_json(
            json!({ "ok": false, "error": "No hay unidades vendidas: el total cobrado debe ser S/ 0.00." }),
        );

    assert_eq!(ShopRoute::find(route.id).await?.expect("route").status, "active");
    assert_eq!(route_items(route.id).await?[0].quantity_returned, None);
    assert_eq!(stock_of(&can).await?, 0);
    app.assert_database_empty("sales").await;

    Ok(())
}

#[laravel::test]
async fn returning_more_than_was_dispatched_rolls_everything_back(app: Application) -> laravel::Result<()> {
    let beer = product("LIC-001", "Cerveza").await?;
    let can = variant(&beer, "Lata", "4.50", 0).await?;
    let rum = product("LIC-002", "Ron").await?;
    let bottle = variant(&rum, "750 ml", "32", 0).await?;
    let route = active_route("Ruta Norte").await?;
    let cans = route_item(&route, &can, "Cerveza", "4.50", 6).await?;
    let bottles = route_item(&route, &bottle, "Ron", "32", 3).await?;

    app.post("/api/routes/close")
        .json(json!({
            "routeId": route.id, "collectedTotal": 0, "cashAmount": 0, "yapeAmount": 0,
            "returns": [{ "itemId": cans.id, "returned": 2 }, { "itemId": bottles.id, "returned": 4 }],
        }))
        .await
        .assert_bad_request()
        .assert_exact_json(json!({ "ok": false, "error": "Ron (750 ml): no pueden regresar más de 3 u." }));

    let closed = ShopRoute::find(route.id).await?.expect("route");
    assert_eq!(closed.status, "active");
    assert_eq!(closed.total, None);
    let returned: Vec<_> = route_items(route.id)
        .await?
        .into_iter()
        .map(|i| i.quantity_returned)
        .collect();
    assert_eq!(returned, vec![None, None]);
    assert_eq!(stock_of(&can).await?, 0);
    assert_eq!(stock_of(&bottle).await?, 0);
    app.assert_database_empty("sales").await;

    Ok(())
}

#[laravel::test]
async fn a_closed_or_missing_route_cannot_be_closed(app: Application) -> laravel::Result<()> {
    let route = create!(ShopRoute {
        name: "Ruta vieja",
        status: "closed"
    })
    .await?;

    for route_id in [route.id, route.id + 1000] {
        app.post("/api/routes/close")
            .json(json!({ "routeId": route_id, "collectedTotal": 0, "cashAmount": 0, "yapeAmount": 0, "returns": [] }))
            .await
            .assert_bad_request()
            .assert_exact_json(json!({ "ok": false, "error": "Esta ruta ya fue cerrada o no existe." }));
    }
    app.assert_database_empty("sales").await;

    Ok(())
}

#[laravel::test]
async fn invalid_closings_are_rejected_with_the_reference_messages(app: Application) -> laravel::Result<()> {
    let beer = product("LIC-001", "Cerveza").await?;
    let can = variant(&beer, "Lata", "4.50", 0).await?;
    let route = active_route("Ruta Norte").await?;
    let cans = route_item(&route, &can, "Cerveza", "4.50", 6).await?;
    let id = route.id;
    let close = |collected: Value, cash: Value, yape: Value, returns: Value| json!({ "routeId": id, "collectedTotal": collected, "cashAmount": cash, "yapeAmount": yape, "returns": returns });

    let amounts = "Los montos deben ser números válidos de 0 o más.";
    let returns = "Las cantidades de retorno deben ser enteros de 0 o más.";
    let cases = [
        (json!({}), "Ruta no válida."),
        (json!([]), "Ruta no válida."),
        (json!({ "routeId": 0 }), "Ruta no válida."),
        (json!({ "routeId": "1" }), "Ruta no válida."),
        (json!({ "routeId": 1.5 }), "Ruta no válida."),
        (json!({ "routeId": id }), amounts),
        (close(json!(-1), json!(0), json!(0), json!([])), amounts),
        (close(json!(1_000_001), json!(1_000_001), json!(0), json!([])), amounts),
        (close(json!(10), json!("10"), json!(0), json!([])), amounts),
        (
            close(json!(10), json!(5), json!(4.99), json!([])),
            "Efectivo + Yape debe ser igual al Total Real Cobrado.",
        ),
        (
            close(json!(10), json!(10), json!(0), json!(null)),
            "Datos de retorno no válidos.",
        ),
        (
            close(json!(10), json!(10), json!(0), json!({})),
            "Datos de retorno no válidos.",
        ),
        (
            close(
                json!(10),
                json!(10),
                json!(0),
                json!([{ "itemId": cans.id, "returned": -1 }]),
            ),
            returns,
        ),
        (
            close(
                json!(10),
                json!(10),
                json!(0),
                json!([{ "itemId": cans.id, "returned": 1.5 }]),
            ),
            returns,
        ),
        (
            close(
                json!(10),
                json!(10),
                json!(0),
                json!([{ "itemId": "x", "returned": 1 }]),
            ),
            returns,
        ),
        (close(json!(10), json!(10), json!(0), json!([5])), returns),
    ];

    for (body, message) in cases {
        app.post("/api/routes/close")
            .json(body.clone())
            .await
            .assert_bad_request()
            .assert_exact_json(json!({ "ok": false, "error": message }));
    }

    assert_eq!(ShopRoute::find(route.id).await?.expect("route").status, "active");
    app.assert_database_empty("sales").await;

    Ok(())
}

#[laravel::test]
async fn a_null_return_entry_is_an_internal_error(app: Application) -> laravel::Result<()> {
    let route = active_route("Ruta Norte").await?;

    app.post("/api/routes/close")
        .json(json!({ "routeId": route.id, "collectedTotal": 0, "cashAmount": 0, "yapeAmount": 0, "returns": [null] }))
        .await
        .assert_status(500)
        .assert_exact_json(json!({ "ok": false, "error": "Error interno del servidor." }));

    Ok(())
}

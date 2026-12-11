use app::models::{Product, Sale, SaleItem, ShopRoute, Variant};
use laravel::model::create;
use laravel::numeric::Decimal;
use laravel::testing::prelude::*;
use laravel::time::Timestamp;
use serde_json::Value;

fn at(time: &str) -> Timestamp {
    time.parse().expect("timestamp")
}

fn money(value: &str) -> Decimal {
    value.parse().expect("decimal")
}

async fn product(code: &str, name: &str, category: &str, image: Option<&str>) -> laravel::Result<Product> {
    create!(Product {
        code,
        name,
        brand: "Marca",
        category,
        image: image.map(str::to_string),
    })
    .await
}

async fn variant(product: &Product, label: &str, stock: i32) -> laravel::Result<Variant> {
    create!(Variant {
        product_id: product.id,
        label,
        price: money("1"),
        stock,
    })
    .await
}

async fn sale(created_at: &str, payment_method: &str, total: &str) -> laravel::Result<Sale> {
    create!(Sale {
        payment_method,
        total: money(total),
        created_at: at(created_at),
    })
    .await
}

async fn item(sale: &Sale, variant_id: i32, name: &str, units: i32, subtotal: &str) -> laravel::Result<SaleItem> {
    create!(SaleItem {
        sale_id: sale.id,
        variant_id,
        product_name: name,
        variant_label: "-",
        unit: "Unidad",
        quantity: units,
        base_units: units,
        unit_price: money("1"),
        subtotal: money(subtotal),
    })
    .await
}

async fn closed_route(sale_id: Option<i32>, closed_at: &str, amounts: [&str; 4]) -> laravel::Result<ShopRoute> {
    let [total, system_total, cash, yape] = amounts;
    create!(ShopRoute {
        name: "Ruta",
        status: "closed",
        sale_id,
        total: Some(money(total)),
        system_total: Some(money(system_total)),
        cash_amount: Some(money(cash)),
        yape_amount: Some(money(yape)),
        closed_at: Some(at(closed_at)),
    })
    .await
}

fn point(key: &str, label: &str, cash: f64, yape: f64) -> Value {
    json!({ "key": key, "label": label, "cash": cash, "yape": yape })
}

#[laravel::test]
async fn an_empty_shop_gets_the_current_lima_week_with_zeroes(app: Application) {
    app.travel_to(at("2026-12-10T15:00:00Z"));

    app.get("/api/dashboard").await.assert_ok().assert_exact_json(json!({
        "range": { "key": "week", "from": "2026-12-07", "to": "2026-12-13", "bucket": "day" },
        "data": {
            "summary": { "tickets": 0, "total": 0.0, "cash": 0.0, "yape": 0.0 },
            "previousTotal": 0.0,
            "discounts": { "total": 0.0, "routes": 0, "surcharges": 0.0 },
            "series": [
                point("2026-12-07", "lun 7", 0.0, 0.0),
                point("2026-12-08", "mar 8", 0.0, 0.0),
                point("2026-12-09", "mié 9", 0.0, 0.0),
                point("2026-12-10", "jue 10", 0.0, 0.0),
                point("2026-12-11", "vie 11", 0.0, 0.0),
                point("2026-12-12", "sáb 12", 0.0, 0.0),
                point("2026-12-13", "dom 13", 0.0, 0.0),
            ],
            "topProducts": [],
            "lowStock": { "items": [], "low": 0, "out": 0 },
        },
    }));
}

#[laravel::test]
async fn ranges_are_resolved_like_the_reference(app: Application) {
    app.travel_to(at("2026-12-10T15:00:00Z"));
    let range =
        |key: &str, from: &str, to: &str, bucket: &str| json!({ "key": key, "from": from, "to": to, "bucket": bucket });
    let current_month_so_far = range("custom", "2026-12-01", "2026-12-10", "day");

    let cases = [
        ("", range("week", "2026-12-07", "2026-12-13", "day")),
        ("?range=year", range("week", "2026-12-07", "2026-12-13", "day")),
        ("?range=month", range("month", "2026-12-01", "2026-12-31", "week")),
        (
            "?range=month&range=custom",
            range("month", "2026-12-01", "2026-12-31", "week"),
        ),
        ("?range=custom", current_month_so_far.clone()),
        (
            "?range=custom&from=2026-02-30&to=10-12-2026",
            current_month_so_far.clone(),
        ),
        ("?range=custom&from=0050-01-01&to=", current_month_so_far.clone()),
        ("?range=custom&from=%202026-12-03", current_month_so_far.clone()),
        (
            "?range=cus%74om&from=2026-12-0%33&to=2026-12-05",
            range("custom", "2026-12-03", "2026-12-05", "day"),
        ),
        (
            "?range=custom&from=2026-12-20&to=2026-12-01",
            range("custom", "2026-12-01", "2026-12-20", "day"),
        ),
        (
            "?range=custom&from=2026-01-01&to=2026-02-02",
            range("custom", "2026-01-01", "2026-02-02", "week"),
        ),
        (
            "?range=custom&from=2026-01-01&to=2026-07-01",
            range("custom", "2026-01-01", "2026-07-01", "month"),
        ),
        (
            "?range=custom&from=2020-01-01&to=2026-12-10",
            range("custom", "2025-12-09", "2026-12-10", "month"),
        ),
    ];

    for (query, expected) in cases {
        let response = app.get(format!("/api/dashboard{query}")).await;
        response.assert_ok();
        assert_eq!(response.json()["range"], expected, "query {query:?}");
    }
}

#[laravel::test]
async fn buckets_are_labelled_by_week_and_by_month(app: Application) {
    app.travel_to(at("2026-12-10T15:00:00Z"));

    let month = app.get("/api/dashboard?range=month").await.json();
    let keys: Vec<(&str, &str)> = month["data"]["series"]
        .as_array()
        .expect("series")
        .iter()
        .map(|p| (p["key"].as_str().unwrap(), p["label"].as_str().unwrap()))
        .collect();
    assert_eq!(
        keys,
        vec![
            ("2026-11-30", "Sem 30 nov."),
            ("2026-12-07", "Sem 7 dic."),
            ("2026-12-14", "Sem 14 dic."),
            ("2026-12-21", "Sem 21 dic."),
            ("2026-12-28", "Sem 28 dic."),
        ]
    );

    let year = app
        .get("/api/dashboard?range=custom&from=2025-12-09&to=2026-12-10")
        .await
        .json();
    let labels: Vec<&str> = year["data"]["series"]
        .as_array()
        .expect("series")
        .iter()
        .map(|p| p["label"].as_str().unwrap())
        .collect();
    assert_eq!(
        labels,
        vec![
            "dic. 25", "ene. 26", "feb. 26", "mar. 26", "abr. 26", "may. 26", "jun. 26", "jul. 26", "ago. 26",
            "set. 26", "oct. 26", "nov. 26", "dic. 26",
        ]
    );
}

#[laravel::test]
async fn the_week_aggregates_sales_by_lima_day_with_routes_top_products_and_low_stock(
    app: Application,
) -> laravel::Result<()> {
    // 04:30 UTC on December 8th is 23:30 on Monday December 7th in Lima.
    app.travel_to(at("2026-12-08T04:30:00Z"));
    let thread = product("MER-001", "Hilo", "Mercería", Some("/products/hilo.png")).await?;
    let red = variant(&thread, "Rojo", 100).await?;
    let blue = variant(&thread, "Azul", 10).await?;
    let beer = product("BEB-001", "Cerveza", "Bebidas", None).await?;
    let can = variant(&beer, "Lata", 3).await?;
    let candle = product("VAR-001", "Velas", "Varios", None).await?;
    let white = variant(&candle, "Blanca", 0).await?;

    let late_monday = sale("2026-12-08T04:30:00Z", "Efectivo", "50").await?;
    item(&late_monday, red.id, "Hilo", 10, "50").await?;
    let late_sunday = sale("2026-12-07T04:59:00Z", "Yape/Plin", "20").await?;
    item(&late_sunday, can.id, "Cerveza", 4, "20").await?;
    let route_sale = sale("2026-12-07T15:00:00Z", "Mixto", "30").await?;
    item(&route_sale, can.id, "Cerveza", 2, "34").await?;
    closed_route(Some(route_sale.id), "2026-12-07T15:00:00Z", ["30", "34", "10", "20"]).await?;
    closed_route(None, "2026-12-09T15:00:00Z", ["12", "10", "12", "0"]).await?;
    let wednesday = sale("2026-12-09T20:00:00Z", "Yape/Plin", "12.5").await?;
    item(&wednesday, white.id + 1000, "Producto borrado", 5, "12.5").await?;
    let next_monday = sale("2026-12-14T06:00:00Z", "Efectivo", "99").await?;
    item(&next_monday, red.id, "Hilo", 1, "99").await?;

    let all_revenue = 50.0 + 34.0 + 12.5;
    app.get("/api/dashboard?range=week")
        .await
        .assert_ok()
        .assert_exact_json(json!({
            "range": { "key": "week", "from": "2026-12-07", "to": "2026-12-13", "bucket": "day" },
            "data": {
                "summary": { "tickets": 3, "total": 92.5, "cash": 60.0, "yape": 32.5 },
                "previousTotal": 20.0,
                "discounts": { "total": 4.0, "routes": 1, "surcharges": 2.0 },
                "series": [
                    point("2026-12-07", "lun 7", 60.0, 20.0),
                    point("2026-12-08", "mar 8", 0.0, 0.0),
                    point("2026-12-09", "mié 9", 0.0, 12.5),
                    point("2026-12-10", "jue 10", 0.0, 0.0),
                    point("2026-12-11", "vie 11", 0.0, 0.0),
                    point("2026-12-12", "sáb 12", 0.0, 0.0),
                    point("2026-12-13", "dom 13", 0.0, 0.0),
                ],
                "topProducts": [
                    {
                        "id": thread.id, "name": "Hilo", "image": "/products/hilo.png", "units": 10, "revenue": 50.0,
                        "category": "Mercería", "share": 50.0 / all_revenue,
                    },
                    {
                        "id": beer.id, "name": "Cerveza", "image": null, "units": 2, "revenue": 34.0,
                        "category": "Varios", "share": 34.0 / all_revenue,
                    },
                    {
                        "id": null, "name": "Producto borrado", "image": null, "units": 5, "revenue": 12.5,
                        "category": "Varios", "share": 12.5 / all_revenue,
                    },
                ],
                "lowStock": {
                    "items": [
                        { "name": "Velas", "label": "Blanca", "stock": 0, "variantId": white.id, "category": "Varios" },
                        { "name": "Cerveza", "label": "Lata", "stock": 3, "variantId": can.id, "category": "Varios" },
                        { "name": "Hilo", "label": "Azul", "stock": 10, "variantId": blue.id, "category": "Mercería" },
                    ],
                    "low": 2,
                    "out": 1,
                },
            },
        }));

    Ok(())
}

#[laravel::test]
async fn the_month_compares_with_the_same_elapsed_days_before_it(app: Application) -> laravel::Result<()> {
    app.travel_to(at("2026-12-10T15:00:00Z"));
    sale("2026-12-01T17:00:00Z", "Efectivo", "10").await?;
    sale("2026-12-15T17:00:00Z", "Yape/Plin", "7.25").await?;
    sale("2026-11-21T17:00:00Z", "Efectivo", "3").await?;
    sale("2026-11-20T17:00:00Z", "Efectivo", "1000").await?;

    let body = app.get("/api/dashboard?range=month").await.assert_ok().json();

    assert_eq!(body["data"]["previousTotal"], json!(3.0));
    assert_eq!(
        body["data"]["summary"],
        json!({ "tickets": 2, "total": 17.25, "cash": 10.0, "yape": 7.25 })
    );
    assert_eq!(
        body["data"]["series"],
        json!([
            point("2026-11-30", "Sem 30 nov.", 10.0, 0.0),
            point("2026-12-07", "Sem 7 dic.", 0.0, 0.0),
            point("2026-12-14", "Sem 14 dic.", 0.0, 7.25),
            point("2026-12-21", "Sem 21 dic.", 0.0, 0.0),
            point("2026-12-28", "Sem 28 dic.", 0.0, 0.0),
        ])
    );

    Ok(())
}

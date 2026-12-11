use app::models::{Product, Sale, SaleItem, Variant};
use app::support::json::iso_timestamp;
use laravel::model::create;
use laravel::numeric::Decimal;
use laravel::testing::prelude::*;
use serde_json::Value;

async fn product(code: &str, name: &str, pack_size: i32, box_size: i32) -> laravel::Result<Product> {
    create!(Product {
        code,
        name,
        brand: "Marca",
        category: "Mercería",
        pack_size,
        box_size,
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

#[laravel::test]
async fn a_sale_is_registered_with_its_items_and_stock_is_decremented(app: Application) -> laravel::Result<()> {
    let thread = product("MER-001", "Hilo de coser", 12, 144).await?;
    let red = variant(&thread, "Rojo", "2.50", 500).await?;
    let pencil = product("LIB-001", "Lápiz", 1, 1).await?;
    let graphite = variant(&pencil, "HB", "0.80", 10).await?;

    let response = app
        .post("/api/sales")
        .json(json!({
            "lines": [
                { "variantId": red.id, "unit": "Unidad", "quantity": 2 },
                { "variantId": red.id, "unit": "Paquete", "quantity": 1 },
                { "variantId": graphite.id, "unit": "Unidad", "quantity": 3 },
                { "variantId": red.id, "unit": "Caja", "quantity": 2 },
                { "variantId": red.id, "unit": "Unidad", "quantity": 1 },
            ],
            "paymentMethod": "Yape/Plin",
            "customerName": "  Ana Torres  ",
            "customerDoc": " 12345678 ",
        }))
        .await;

    let body = response.json();
    let sale_id = body["ticket"]["id"].as_i64().expect("sale id") as i32;
    let sale = Sale::find(sale_id).await?.expect("stored sale");

    response.assert_ok().assert_exact_json(json!({
        "ok": true,
        "ticket": {
            "id": sale.id,
            "createdAt": iso_timestamp(&sale.created_at),
            "customerName": "Ana Torres",
            "customerDoc": "12345678",
            "paymentMethod": "Yape/Plin",
            "total": 759.9,
            "items": [
                { "productName": "Hilo de coser", "variantLabel": "Rojo", "unit": "Unidad", "quantity": 3, "unitPrice": 2.5, "subtotal": 7.5 },
                { "productName": "Hilo de coser", "variantLabel": "Rojo", "unit": "Paquete x12", "quantity": 1, "unitPrice": 30.0, "subtotal": 30.0 },
                { "productName": "Lápiz", "variantLabel": "HB", "unit": "Unidad", "quantity": 3, "unitPrice": 0.8, "subtotal": 2.4 },
                { "productName": "Hilo de coser", "variantLabel": "Rojo", "unit": "Caja x144", "quantity": 2, "unitPrice": 360.0, "subtotal": 720.0 },
            ],
        },
    }));

    assert_eq!(sale.customer_name.as_deref(), Some("Ana Torres"));
    assert_eq!(sale.customer_doc.as_deref(), Some("12345678"));
    assert_eq!(sale.payment_method, "Yape/Plin");
    assert_eq!(sale.total.to_string(), "759.90");

    let items = SaleItem::query()
        .filter(SaleItem::sale_id.eq(sale.id))
        .order_by(SaleItem::id.asc())
        .get()
        .await?;
    let stored: Vec<_> = items
        .iter()
        .map(|item| {
            (
                item.variant_id,
                item.product_name.as_str(),
                item.variant_label.as_str(),
                item.unit.as_str(),
                item.quantity,
                item.base_units,
                item.unit_price.to_string(),
                item.subtotal.to_string(),
            )
        })
        .collect();
    assert_eq!(
        stored,
        vec![
            (
                red.id,
                "Hilo de coser",
                "Rojo",
                "Unidad",
                3,
                3,
                "2.50".to_string(),
                "7.50".to_string()
            ),
            (
                red.id,
                "Hilo de coser",
                "Rojo",
                "Paquete x12",
                1,
                12,
                "30.00".to_string(),
                "30.00".to_string()
            ),
            (
                graphite.id,
                "Lápiz",
                "HB",
                "Unidad",
                3,
                3,
                "0.80".to_string(),
                "2.40".to_string()
            ),
            (
                red.id,
                "Hilo de coser",
                "Rojo",
                "Caja x144",
                2,
                288,
                "360.00".to_string(),
                "720.00".to_string()
            ),
        ]
    );

    assert_eq!(stock_of(&red).await?, 500 - 3 - 12 - 288);
    assert_eq!(stock_of(&graphite).await?, 7);

    Ok(())
}

#[laravel::test]
async fn an_anonymous_cash_sale_stores_null_customer_fields(app: Application) -> laravel::Result<()> {
    let candle = product("VAR-001", "Velas", 1, 1).await?;
    let white = variant(&candle, "Blanca", "1.20", 5).await?;

    let response = app
        .post("/api/sales")
        .json(json!({
            "lines": [{ "variantId": white.id, "unit": "Unidad", "quantity": 5 }],
            "paymentMethod": "Efectivo",
            "customerName": "   ",
            "customerDoc": "",
        }))
        .await;

    response.assert_ok().assert_json(json!({
        "ok": true,
        "ticket": { "customerName": null, "customerDoc": null, "paymentMethod": "Efectivo", "total": 6.0 },
    }));
    app.assert_database_has(
        "sales",
        json!({ "customer_name": null, "customer_doc": null, "payment_method": "Efectivo" }),
    )
    .await;
    assert_eq!(stock_of(&white).await?, 0);

    Ok(())
}

#[laravel::test]
async fn a_sale_with_insufficient_stock_is_rejected_and_nothing_is_persisted(app: Application) -> laravel::Result<()> {
    let thread = product("MER-001", "Hilo de coser", 12, 144).await?;
    let red = variant(&thread, "Rojo", "2.50", 100).await?;
    let blue = variant(&thread, "Azul", "2.50", 20).await?;

    app.post("/api/sales")
        .json(json!({
            "lines": [
                { "variantId": red.id, "unit": "Unidad", "quantity": 5 },
                { "variantId": blue.id, "unit": "Paquete", "quantity": 1 },
                { "variantId": blue.id, "unit": "Unidad", "quantity": 9 },
            ],
            "paymentMethod": "Efectivo",
        }))
        .await
        .assert_bad_request()
        .assert_exact_json(json!({
            "ok": false,
            "error": "Stock insuficiente: Hilo de coser (Azul). Disponible: 20 u.",
        }));

    app.assert_database_empty("sales").await;
    app.assert_database_empty("sale_items").await;
    assert_eq!(stock_of(&red).await?, 100);
    assert_eq!(stock_of(&blue).await?, 20);

    Ok(())
}

#[laravel::test]
async fn invalid_sales_are_rejected_with_the_reference_messages(app: Application) -> laravel::Result<()> {
    let thread = product("MER-001", "Hilo de coser", 12, 1).await?;
    let red = variant(&thread, "Rojo", "2.50", 100).await?;
    let pencil = product("LIB-001", "Lápiz", 1, 24).await?;
    let graphite = variant(&pencil, "HB", "0.80", 100).await?;
    let line = |unit: &str, quantity: Value| json!({ "variantId": red.id, "unit": unit, "quantity": quantity });
    let too_many: Vec<Value> = (0..61).map(|_| line("Unidad", json!(1))).collect();

    let cases = [
        (json!({}), "Agrega al menos un producto."),
        (
            json!({ "lines": [], "paymentMethod": "Efectivo" }),
            "Agrega al menos un producto.",
        ),
        (
            json!({ "lines": "x", "paymentMethod": "Efectivo" }),
            "Agrega al menos un producto.",
        ),
        (json!([1, 2]), "Agrega al menos un producto."),
        (
            json!({ "lines": too_many, "paymentMethod": "Efectivo" }),
            "Demasiados ítems en una sola venta.",
        ),
        (
            json!({ "lines": [line("Unidad", json!(1))], "paymentMethod": "Tarjeta" }),
            "Medio de pago no válido.",
        ),
        (
            json!({ "lines": [line("Unidad", json!(1))] }),
            "Medio de pago no válido.",
        ),
        (
            json!({ "lines": [line("Unidad", json!(1))], "paymentMethod": "Efectivo", "customerDoc": "1234567" }),
            "El DNI debe tener 8 dígitos o el RUC 11 dígitos.",
        ),
        (
            json!({ "lines": [line("Unidad", json!(1))], "paymentMethod": "Efectivo", "customerDoc": "2060123456A" }),
            "El DNI debe tener 8 dígitos o el RUC 11 dígitos.",
        ),
        (
            json!({ "lines": [{ "variantId": 0, "unit": "Unidad", "quantity": 1 }], "paymentMethod": "Efectivo" }),
            "Producto no válido.",
        ),
        (
            json!({ "lines": [{ "variantId": "1", "unit": "Unidad", "quantity": 1 }], "paymentMethod": "Efectivo" }),
            "Producto no válido.",
        ),
        (
            json!({ "lines": [line("Docena", json!(1))], "paymentMethod": "Efectivo" }),
            "Unidad de venta no válida.",
        ),
        (
            json!({ "lines": [line("Unidad", json!(0))], "paymentMethod": "Efectivo" }),
            "Las cantidades deben ser enteros entre 1 y 1000.",
        ),
        (
            json!({ "lines": [line("Unidad", json!(1001))], "paymentMethod": "Efectivo" }),
            "Las cantidades deben ser enteros entre 1 y 1000.",
        ),
        (
            json!({ "lines": [line("Unidad", json!(1.5))], "paymentMethod": "Efectivo" }),
            "Las cantidades deben ser enteros entre 1 y 1000.",
        ),
        (
            json!({ "lines": [{ "variantId": red.id + graphite.id + 1000, "unit": "Unidad", "quantity": 1 }], "paymentMethod": "Efectivo" }),
            "Algún producto ya no está disponible.",
        ),
        (
            json!({ "lines": [{ "variantId": graphite.id, "unit": "Paquete", "quantity": 1 }], "paymentMethod": "Efectivo" }),
            "Lápiz no se vende por paquete.",
        ),
        (
            json!({ "lines": [line("Caja", json!(1))], "paymentMethod": "Efectivo" }),
            "Hilo de coser no se vende por caja.",
        ),
    ];

    for (body, message) in cases {
        app.post("/api/sales")
            .json(body.clone())
            .await
            .assert_bad_request()
            .assert_exact_json(json!({ "ok": false, "error": message }));
    }

    app.assert_database_empty("sales").await;
    assert_eq!(stock_of(&red).await?, 100);
    assert_eq!(stock_of(&graphite).await?, 100);

    Ok(())
}

#[laravel::test]
async fn a_whole_number_written_as_a_decimal_is_a_valid_quantity(app: Application) -> laravel::Result<()> {
    let candle = product("VAR-001", "Velas", 1, 1).await?;
    let white = variant(&candle, "Blanca", "1.20", 5).await?;

    app.post("/api/sales")
        .json(json!({
            "lines": [{ "variantId": white.id, "unit": "Unidad", "quantity": 2.0 }],
            "paymentMethod": "Efectivo",
        }))
        .await
        .assert_ok()
        .assert_json(json!({ "ok": true, "ticket": { "total": 2.4 } }));
    assert_eq!(stock_of(&white).await?, 3);

    Ok(())
}

#[laravel::test]
async fn malformed_json_is_a_bad_request(app: Application) {
    for body in ["{\"lines\": [", "\"just a string\"", "42"] {
        app.post("/api/sales")
            .header("content-type", "application/json")
            .body(body)
            .await
            .assert_bad_request()
            .assert_exact_json(json!({ "ok": false, "error": "Solicitud no válida." }));
    }
}

#[laravel::test]
async fn a_null_sale_line_is_an_internal_error(app: Application) {
    app.post("/api/sales")
        .json(json!({ "lines": [null], "paymentMethod": "Efectivo" }))
        .await
        .assert_status(500)
        .assert_exact_json(json!({ "ok": false, "error": "Error interno del servidor." }));
}

#[laravel::test]
async fn a_variant_id_beyond_the_integer_column_fails_like_a_database_error(app: Application) {
    app.post("/api/sales")
        .json(json!({
            "lines": [{ "variantId": 3_000_000_000_i64, "unit": "Unidad", "quantity": 1 }],
            "paymentMethod": "Efectivo",
        }))
        .await
        .assert_bad_request()
        .assert_exact_json(json!({ "ok": false, "error": "No se pudo registrar la venta. Inténtalo nuevamente." }));
    app.assert_database_empty("sales").await;
}

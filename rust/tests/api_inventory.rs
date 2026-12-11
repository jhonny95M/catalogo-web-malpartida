use app::models::{Product, StockEntry, Variant};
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

async fn variants_of(product_id: i32) -> laravel::Result<Vec<Variant>> {
    Variant::query()
        .filter(Variant::product_id.eq(product_id))
        .order_by(Variant::id.asc())
        .get()
        .await
}

async fn entries_of(variant_id: i32) -> laravel::Result<Vec<StockEntry>> {
    StockEntry::query()
        .filter(StockEntry::variant_id.eq(variant_id))
        .order_by(StockEntry::id.asc())
        .get()
        .await
}

fn product_body() -> Value {
    json!({
        "code": " hil-002 ",
        "name": "  Hilo grueso ",
        "brand": "Coats",
        "category": "Mercería",
        "variantType": "Color",
        "image": "/products/hilo.png",
        "discount": 15,
        "packSize": 12,
        "boxSize": 144,
        "variants": [
            { "label": " Negro ", "swatch": "#000000", "price": 2.555, "initialStock": 30 },
            { "label": "Blanco", "swatch": "white", "price": 3, "initialStock": 0 },
        ],
    })
}

#[laravel::test]
async fn a_product_is_created_with_its_variants_and_initial_stock(app: Application) -> laravel::Result<()> {
    app.post("/api/products")
        .json(product_body())
        .await
        .assert_ok()
        .assert_exact_json(json!({ "ok": true }));

    let product = Product::first_where(Product::code.eq("HIL-002"))
        .await?
        .expect("created product");
    assert_eq!(
        (
            product.name.as_str(),
            product.brand.as_str(),
            product.category.as_str(),
            product.variant_type.as_str(),
            product.image.as_deref(),
            product.discount,
            product.pack_size,
            product.box_size,
        ),
        (
            "Hilo grueso",
            "Coats",
            "Mercería",
            "Color",
            Some("/products/hilo.png"),
            Some(15),
            12,
            144
        )
    );

    let variants = variants_of(product.id).await?;
    let stored: Vec<_> = variants
        .iter()
        .map(|v| (v.label.as_str(), v.swatch.as_deref(), v.price.to_string(), v.stock))
        .collect();
    assert_eq!(
        stored,
        vec![
            ("Negro", Some("#000000"), "2.56".to_string(), 30),
            ("Blanco", None, "3.00".to_string(), 0),
        ]
    );

    let entries = entries_of(variants[0].id).await?;
    assert_eq!(entries.len(), 1);
    assert_eq!(
        (
            entries[0].unit.as_str(),
            entries[0].quantity,
            entries[0].base_units,
            entries[0].note.as_deref()
        ),
        ("Unidad", 30, 30, Some("Stock inicial"))
    );
    assert!(entries_of(variants[1].id).await?.is_empty());

    Ok(())
}

#[laravel::test]
async fn invalid_images_are_dropped_and_a_missing_discount_is_null(app: Application) -> laravel::Result<()> {
    let mut body = product_body();
    body["image"] = json!("https://example.com/x.png");
    body["discount"] = json!(null);

    app.post("/api/products").json(body).await.assert_ok();

    app.assert_database_has(
        "products",
        json!({ "code": "HIL-002", "image": null, "discount": null }),
    )
    .await;

    Ok(())
}

#[laravel::test]
async fn a_duplicate_product_code_is_rejected(app: Application) -> laravel::Result<()> {
    product("HIL-002", "Hilo", 1, 1).await?;

    app.post("/api/products")
        .json(product_body())
        .await
        .assert_bad_request()
        .assert_exact_json(json!({ "ok": false, "error": "El código HIL-002 ya existe." }));
    app.assert_database_count("products", 1).await;
    app.assert_database_empty("variants").await;

    Ok(())
}

#[laravel::test]
async fn invalid_products_are_rejected_with_the_reference_messages(app: Application) {
    let with = |field: &str, value: Value| {
        let mut body = product_body();
        body[field] = value;
        body
    };
    let with_variant = |field: &str, value: Value| {
        let mut body = product_body();
        body["variants"][0][field] = value;
        body
    };

    let cases = [
        (json!({}), "El código solo admite letras, números y guiones."),
        (
            with("code", json!("A")),
            "El código solo admite letras, números y guiones.",
        ),
        (
            with("code", json!("AB CD")),
            "El código solo admite letras, números y guiones.",
        ),
        (with("name", json!(" x ")), "Ingresa el nombre del producto."),
        (with("brand", json!("  ")), "Ingresa la marca."),
        (with("category", json!("Ferretería")), "Categoría no válida."),
        (with("variantType", json!("Peso")), "Tipo de atributo no válido."),
        (with("discount", json!(0)), "El descuento debe estar entre 1% y 90%."),
        (with("discount", json!(91)), "El descuento debe estar entre 1% y 90%."),
        (
            with("packSize", json!(0)),
            "Las equivalencias de paquete y caja deben ser números enteros positivos.",
        ),
        (
            with("boxSize", json!(1.5)),
            "Las equivalencias de paquete y caja deben ser números enteros positivos.",
        ),
        (with("boxSize", json!(6)), "La caja debe contener al menos un paquete."),
        (with("variants", json!([])), "Agrega entre 1 y 20 variantes."),
        (
            with("variants", json!((0..21).map(|_| json!({})).collect::<Vec<_>>())),
            "Agrega entre 1 y 20 variantes.",
        ),
        (
            with_variant("label", json!("  ")),
            "Cada variante necesita un nombre (ej. color o medida).",
        ),
        (with_variant("price", json!(0)), "Precio no válido para \"Negro\"."),
        (with_variant("price", json!("2.50")), "Precio no válido para \"Negro\"."),
        (with_variant("price", json!(100001)), "Precio no válido para \"Negro\"."),
        (
            with_variant("initialStock", json!(-1)),
            "Stock inicial no válido para \"Negro\".",
        ),
        (with_variant("id", json!(0)), "Variante no válida."),
        (with_variant("id", json!(null)), "Variante no válida."),
        (with("variants", json!([null])), "No se pudo registrar el producto."),
    ];

    for (body, message) in cases {
        app.post("/api/products")
            .json(body.clone())
            .await
            .assert_bad_request()
            .assert_exact_json(json!({ "ok": false, "error": message }));
    }

    app.assert_database_empty("products").await;
}

#[laravel::test]
async fn a_product_is_updated_and_new_variants_are_added(app: Application) -> laravel::Result<()> {
    let thread = product("HIL-001", "Hilo", 1, 1).await?;
    let red = variant(&thread, "Rojo", "2.50", 40).await?;
    let other = product("VAR-001", "Velas", 1, 1).await?;
    let foreign = variant(&other, "Blanca", "1.20", 5).await?;

    let mut body = product_body();
    body["variants"] = json!([
        { "id": red.id, "label": "Rojo intenso", "swatch": "#AA0000", "price": 2.8, "initialStock": 999 },
        { "id": foreign.id, "label": "Robada", "swatch": null, "price": 9, "initialStock": 0 },
        { "label": "Verde", "swatch": null, "price": 2.5, "initialStock": 12 },
    ]);

    app.put(format!("/api/products/{}", thread.id))
        .json(body)
        .await
        .assert_ok()
        .assert_exact_json(json!({ "ok": true }));

    let updated = Product::find(thread.id).await?.expect("product");
    assert_eq!(
        (
            updated.code.as_str(),
            updated.name.as_str(),
            updated.discount,
            updated.pack_size,
            updated.box_size
        ),
        ("HIL-002", "Hilo grueso", Some(15), 12, 144)
    );

    let variants = variants_of(thread.id).await?;
    let stored: Vec<_> = variants
        .iter()
        .map(|v| (v.label.as_str(), v.swatch.as_deref(), v.price.to_string(), v.stock))
        .collect();
    assert_eq!(
        stored,
        vec![
            ("Rojo intenso", Some("#AA0000"), "2.80".to_string(), 40),
            ("Verde", None, "2.50".to_string(), 12),
        ]
    );
    assert!(entries_of(red.id).await?.is_empty());
    assert_eq!(entries_of(variants[1].id).await?.len(), 1);

    let untouched = Variant::find(foreign.id).await?.expect("foreign variant");
    assert_eq!(
        (untouched.label.as_str(), untouched.price.to_string()),
        ("Blanca", "1.20".to_string())
    );

    Ok(())
}

#[laravel::test]
async fn updating_a_product_reports_the_reference_errors(app: Application) -> laravel::Result<()> {
    let thread = product("HIL-001", "Hilo", 1, 1).await?;
    product("HIL-002", "Otro hilo", 1, 1).await?;

    app.put(format!("/api/products/{}", thread.id))
        .json(product_body())
        .await
        .assert_bad_request()
        .assert_exact_json(json!({ "ok": false, "error": "El código HIL-002 ya pertenece a otro producto." }));

    let mut body = product_body();
    body["code"] = json!("NEW-001");
    app.put(format!("/api/products/{}", thread.id + 1000))
        .json(body.clone())
        .await
        .assert_bad_request()
        .assert_exact_json(json!({ "ok": false, "error": "El producto ya no existe." }));

    for id in ["abc", "0", "1.5"] {
        app.put(format!("/api/products/{id}"))
            .json(body.clone())
            .await
            .assert_bad_request()
            .assert_exact_json(json!({ "ok": false, "error": "Producto no válido." }));
    }

    app.assert_database_has(
        "products",
        json!({ "id": thread.id, "code": "HIL-001", "name": "Hilo" }),
    )
    .await;

    Ok(())
}

#[laravel::test]
async fn stock_entries_add_base_units_by_sale_unit(app: Application) -> laravel::Result<()> {
    let thread = product("HIL-001", "Hilo", 12, 144).await?;
    let red = variant(&thread, "Rojo", "2.50", 10).await?;

    for (unit, quantity, note) in [
        ("Caja", 2, json!("  Proveedor Lima  ")),
        ("Paquete", 3, json!("")),
        ("Unidad", 4, json!(null)),
    ] {
        app.post("/api/stock-entries")
            .json(json!({ "variantId": red.id, "unit": unit, "quantity": quantity, "note": note }))
            .await
            .assert_ok()
            .assert_exact_json(json!({ "ok": true }));
    }

    assert_eq!(Variant::find(red.id).await?.expect("variant").stock, 10 + 288 + 36 + 4);
    let entries: Vec<_> = entries_of(red.id)
        .await?
        .into_iter()
        .map(|e| (e.unit, e.quantity, e.base_units, e.note))
        .collect();
    assert_eq!(
        entries,
        vec![
            ("Caja".to_string(), 2, 288, Some("Proveedor Lima".to_string())),
            ("Paquete".to_string(), 3, 36, None),
            ("Unidad".to_string(), 4, 4, None),
        ]
    );

    Ok(())
}

#[laravel::test]
async fn invalid_stock_entries_are_rejected_with_the_reference_messages(app: Application) -> laravel::Result<()> {
    let candle = product("VAR-001", "Velas", 1, 1).await?;
    let white = variant(&candle, "Blanca", "1.20", 5).await?;

    let cases = [
        (json!({}), "Selecciona un producto."),
        (
            json!({ "variantId": "1", "unit": "Unidad", "quantity": 1 }),
            "Selecciona un producto.",
        ),
        (
            json!({ "variantId": white.id, "unit": "Docena", "quantity": 1 }),
            "Unidad no válida.",
        ),
        (
            json!({ "variantId": white.id, "unit": "Unidad", "quantity": 0 }),
            "La cantidad debe ser un entero mayor a 0.",
        ),
        (
            json!({ "variantId": white.id, "unit": "Unidad", "quantity": 100001 }),
            "La cantidad debe ser un entero mayor a 0.",
        ),
        (
            json!({ "variantId": white.id + 1000, "unit": "Unidad", "quantity": 1 }),
            "El producto ya no existe.",
        ),
        (
            json!({ "variantId": white.id, "unit": "Paquete", "quantity": 1 }),
            "Este producto no maneja paquetes.",
        ),
        (
            json!({ "variantId": white.id, "unit": "Caja", "quantity": 1 }),
            "Este producto no maneja cajas.",
        ),
    ];

    for (body, message) in cases {
        app.post("/api/stock-entries")
            .json(body.clone())
            .await
            .assert_bad_request()
            .assert_exact_json(json!({ "ok": false, "error": message }));
    }

    app.assert_database_empty("stock_entries").await;
    assert_eq!(Variant::find(white.id).await?.expect("variant").stock, 5);

    Ok(())
}

#[laravel::test]
async fn malformed_json_is_a_bad_request_for_every_write(app: Application) {
    for (method, uri) in [
        ("POST", "/api/products"),
        ("PUT", "/api/products/1"),
        ("POST", "/api/stock-entries"),
    ] {
        let request = if method == "POST" { app.post(uri) } else { app.put(uri) };
        request
            .header("content-type", "application/json")
            .body("{oops")
            .await
            .assert_bad_request()
            .assert_exact_json(json!({ "ok": false, "error": "Solicitud no válida." }));
    }
}

#[laravel::test]
async fn a_failure_after_the_product_update_rolls_the_whole_update_back(app: Application) -> laravel::Result<()> {
    let thread = product("HIL-001", "Hilo", 1, 1).await?;
    let mut body = product_body();
    body["variants"] = json!([
        { "label": "Verde", "swatch": null, "price": 2.5, "initialStock": 12 },
        { "id": 3_000_000_000_i64, "label": "Fuera de rango", "swatch": null, "price": 1, "initialStock": 0 },
    ]);

    app.put(format!("/api/products/{}", thread.id))
        .json(body)
        .await
        .assert_bad_request()
        .assert_exact_json(json!({ "ok": false, "error": "No se pudo actualizar el producto." }));

    app.assert_database_has(
        "products",
        json!({ "id": thread.id, "code": "HIL-001", "name": "Hilo" }),
    )
    .await;
    app.assert_database_empty("variants").await;
    app.assert_database_empty("stock_entries").await;

    Ok(())
}

using System.Globalization;
using System.Text.Json.Nodes;
using Catalogo.Web.Tests.Support;

namespace Catalogo.Web.Tests;

/// <summary>Port of <c>rust/tests/api_inventory.rs</c>.</summary>
public sealed class ApiInventoryTests(AppFactory app) : AppTest(app)
{
    private static Task<int> Product(string code, string name, int packSize, int boxSize) =>
        Db.Insert("products", new { code, name, brand = "Marca", category = "Mercería", pack_size = packSize, box_size = boxSize });

    private static Task<int> Variant(int product, string label, string price, int stock) =>
        Db.Insert("variants", new { product_id = product, label, price = decimal.Parse(price, CultureInfo.InvariantCulture), stock });

    /// <summary>(label, swatch, price, stock) of the product's variants in id order.</summary>
    private static Task<List<object?[]>> VariantsOf(int productId) =>
        Db.Rows("SELECT label, swatch, price::text, stock, id FROM variants WHERE product_id = $1 ORDER BY id", productId);

    /// <summary>(unit, quantity, base_units, note) of the variant's stock entries in id order.</summary>
    private static Task<List<object?[]>> EntriesOf(int variantId) =>
        Db.Rows("SELECT unit, quantity, base_units, note FROM stock_entries WHERE variant_id = $1 ORDER BY id", variantId);

    private static JsonObject ProductBody() => JsonNode.Parse("""
        {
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
                { "label": "Blanco", "swatch": "white", "price": 3, "initialStock": 0 }
            ]
        }
        """)!.AsObject();

    [Fact]
    public async Task a_product_is_created_with_its_variants_and_initial_stock()
    {
        (await Post("/api/products", ProductBody())).AssertOk().AssertExactJson(new { ok = true });

        var product = (await Db.Rows(
            "SELECT id, name, brand, category, variant_type, image, discount, pack_size, box_size FROM products WHERE code = 'HIL-002'")).Single();
        Assert.Equal(new object?[] { "Hilo grueso", "Coats", "Mercería", "Color", "/products/hilo.png", 15, 12, 144 }, product[1..]);

        var variants = await VariantsOf((int)product[0]!);
        Assert.Equal(
            new object?[][] { ["Negro", "#000000", "2.56", 30], ["Blanco", null, "3.00", 0] },
            variants.Select(v => v[..4]));

        var entries = await EntriesOf((int)variants[0][4]!);
        Assert.Single(entries);
        Assert.Equal(new object?[] { "Unidad", 30, 30, "Stock inicial" }, entries[0]);
        Assert.Empty(await EntriesOf((int)variants[1][4]!));
    }

    [Fact]
    public async Task invalid_images_are_dropped_and_a_missing_discount_is_null()
    {
        var body = ProductBody();
        body["image"] = "https://example.com/x.png";
        body["discount"] = null;

        (await Post("/api/products", body)).AssertOk();

        await Db.AssertHas("products", new { code = "HIL-002", image = (string?)null, discount = (int?)null });
    }

    [Fact]
    public async Task a_duplicate_product_code_is_rejected()
    {
        await Product("HIL-002", "Hilo", 1, 1);

        (await Post("/api/products", ProductBody()))
            .AssertBadRequest()
            .AssertExactJson(new { ok = false, error = "El código HIL-002 ya existe." });
        await Db.AssertCount("products", 1);
        await Db.AssertEmpty("variants");
    }

    [Fact]
    public async Task invalid_products_are_rejected_with_the_reference_messages()
    {
        static JsonObject With(string field, JsonNode? value)
        {
            var body = ProductBody();
            body[field] = value;
            return body;
        }
        static JsonObject WithVariant(string field, JsonNode? value)
        {
            var body = ProductBody();
            body["variants"]![0]![field] = value;
            return body;
        }

        var cases = new (JsonNode Body, string Message)[]
        {
            (new JsonObject(), "El código solo admite letras, números y guiones."),
            (With("code", "A"), "El código solo admite letras, números y guiones."),
            (With("code", "AB CD"), "El código solo admite letras, números y guiones."),
            (With("name", " x "), "Ingresa el nombre del producto."),
            (With("brand", "  "), "Ingresa la marca."),
            (With("category", "Ferretería"), "Categoría no válida."),
            (With("variantType", "Peso"), "Tipo de atributo no válido."),
            (With("discount", 0), "El descuento debe estar entre 1% y 90%."),
            (With("discount", 91), "El descuento debe estar entre 1% y 90%."),
            (With("packSize", 0), "Las equivalencias de paquete y caja deben ser números enteros positivos."),
            (With("boxSize", 1.5), "Las equivalencias de paquete y caja deben ser números enteros positivos."),
            (With("boxSize", 6), "La caja debe contener al menos un paquete."),
            (With("variants", new JsonArray()), "Agrega entre 1 y 20 variantes."),
            (With("variants", new JsonArray(Enumerable.Range(0, 21).Select(_ => (JsonNode?)new JsonObject()).ToArray())),
                "Agrega entre 1 y 20 variantes."),
            (WithVariant("label", "  "), "Cada variante necesita un nombre (ej. color o medida)."),
            (WithVariant("price", 0), "Precio no válido para \"Negro\"."),
            (WithVariant("price", "2.50"), "Precio no válido para \"Negro\"."),
            (WithVariant("price", 100001), "Precio no válido para \"Negro\"."),
            (WithVariant("initialStock", -1), "Stock inicial no válido para \"Negro\"."),
            (WithVariant("id", 0), "Variante no válida."),
            (WithVariant("id", null), "Variante no válida."),
            (With("variants", new JsonArray((JsonNode?)null)), "No se pudo registrar el producto."),
        };

        foreach (var (body, message) in cases)
        {
            (await Post("/api/products", body)).AssertBadRequest().AssertExactJson(new { ok = false, error = message });
        }

        await Db.AssertEmpty("products");
    }

    [Fact]
    public async Task a_product_is_updated_and_new_variants_are_added()
    {
        var thread = await Product("HIL-001", "Hilo", 1, 1);
        var red = await Variant(thread, "Rojo", "2.50", 40);
        var other = await Product("VAR-001", "Velas", 1, 1);
        var foreign = await Variant(other, "Blanca", "1.20", 5);

        var body = ProductBody();
        body["variants"] = JsonNode.Parse($$"""
            [
                { "id": {{red}}, "label": "Rojo intenso", "swatch": "#AA0000", "price": 2.8, "initialStock": 999 },
                { "id": {{foreign}}, "label": "Robada", "swatch": null, "price": 9, "initialStock": 0 },
                { "label": "Verde", "swatch": null, "price": 2.5, "initialStock": 12 }
            ]
            """);

        (await Put($"/api/products/{thread}", body)).AssertOk().AssertExactJson(new { ok = true });

        var updated = (await Db.Rows("SELECT code, name, discount, pack_size, box_size FROM products WHERE id = $1", thread)).Single();
        Assert.Equal(new object?[] { "HIL-002", "Hilo grueso", 15, 12, 144 }, updated);

        var variants = await VariantsOf(thread);
        Assert.Equal(
            new object?[][] { ["Rojo intenso", "#AA0000", "2.80", 40], ["Verde", null, "2.50", 12] },
            variants.Select(v => v[..4]));
        Assert.Empty(await EntriesOf(red));
        Assert.Single(await EntriesOf((int)variants[1][4]!));

        var untouched = (await Db.Rows("SELECT label, price::text FROM variants WHERE id = $1", foreign)).Single();
        Assert.Equal(new object?[] { "Blanca", "1.20" }, untouched);
    }

    [Fact]
    public async Task updating_a_product_reports_the_reference_errors()
    {
        var thread = await Product("HIL-001", "Hilo", 1, 1);
        await Product("HIL-002", "Otro hilo", 1, 1);

        (await Put($"/api/products/{thread}", ProductBody()))
            .AssertBadRequest()
            .AssertExactJson(new { ok = false, error = "El código HIL-002 ya pertenece a otro producto." });

        var body = ProductBody();
        body["code"] = "NEW-001";
        (await Put($"/api/products/{thread + 1000}", body))
            .AssertBadRequest()
            .AssertExactJson(new { ok = false, error = "El producto ya no existe." });

        foreach (var id in new[] { "abc", "0", "1.5" })
        {
            (await Put($"/api/products/{id}", body))
                .AssertBadRequest()
                .AssertExactJson(new { ok = false, error = "Producto no válido." });
        }

        await Db.AssertHas("products", new { id = thread, code = "HIL-001", name = "Hilo" });
    }

    [Fact]
    public async Task stock_entries_add_base_units_by_sale_unit()
    {
        var thread = await Product("HIL-001", "Hilo", 12, 144);
        var red = await Variant(thread, "Rojo", "2.50", 10);

        foreach (var (unit, quantity, note) in new (string, int, string?)[] { ("Caja", 2, "  Proveedor Lima  "), ("Paquete", 3, ""), ("Unidad", 4, null) })
        {
            (await Post("/api/stock-entries", new { variantId = red, unit, quantity, note }))
                .AssertOk()
                .AssertExactJson(new { ok = true });
        }

        Assert.Equal(10 + 288 + 36 + 4, (int)(await Db.Scalar("SELECT stock FROM variants WHERE id = $1", red))!);
        Assert.Equal(
            new object?[][] { ["Caja", 2, 288, "Proveedor Lima"], ["Paquete", 3, 36, null], ["Unidad", 4, 4, null] },
            await EntriesOf(red));
    }

    [Fact]
    public async Task invalid_stock_entries_are_rejected_with_the_reference_messages()
    {
        var candle = await Product("VAR-001", "Velas", 1, 1);
        var white = await Variant(candle, "Blanca", "1.20", 5);

        var cases = new (object Body, string Message)[]
        {
            (new { }, "Selecciona un producto."),
            (new { variantId = "1", unit = "Unidad", quantity = 1 }, "Selecciona un producto."),
            (new { variantId = white, unit = "Docena", quantity = 1 }, "Unidad no válida."),
            (new { variantId = white, unit = "Unidad", quantity = 0 }, "La cantidad debe ser un entero mayor a 0."),
            (new { variantId = white, unit = "Unidad", quantity = 100001 }, "La cantidad debe ser un entero mayor a 0."),
            (new { variantId = white + 1000, unit = "Unidad", quantity = 1 }, "El producto ya no existe."),
            (new { variantId = white, unit = "Paquete", quantity = 1 }, "Este producto no maneja paquetes."),
            (new { variantId = white, unit = "Caja", quantity = 1 }, "Este producto no maneja cajas."),
        };

        foreach (var (body, message) in cases)
        {
            (await Post("/api/stock-entries", body)).AssertBadRequest().AssertExactJson(new { ok = false, error = message });
        }

        await Db.AssertEmpty("stock_entries");
        Assert.Equal(5, (int)(await Db.Scalar("SELECT stock FROM variants WHERE id = $1", white))!);
    }

    [Fact]
    public async Task malformed_json_is_a_bad_request_for_every_write()
    {
        foreach (var (method, uri) in new[] { (HttpMethod.Post, "/api/products"), (HttpMethod.Put, "/api/products/1"), (HttpMethod.Post, "/api/stock-entries") })
        {
            (await SendRaw(method, uri, "{oops"))
                .AssertBadRequest()
                .AssertExactJson(new { ok = false, error = "Solicitud no válida." });
        }
    }

    [Fact]
    public async Task a_failure_after_the_product_update_rolls_the_whole_update_back()
    {
        var thread = await Product("HIL-001", "Hilo", 1, 1);
        var body = ProductBody();
        body["variants"] = JsonNode.Parse("""
            [
                { "label": "Verde", "swatch": null, "price": 2.5, "initialStock": 12 },
                { "id": 3000000000, "label": "Fuera de rango", "swatch": null, "price": 1, "initialStock": 0 }
            ]
            """);

        (await Put($"/api/products/{thread}", body))
            .AssertBadRequest()
            .AssertExactJson(new { ok = false, error = "No se pudo actualizar el producto." });

        await Db.AssertHas("products", new { id = thread, code = "HIL-001", name = "Hilo" });
        await Db.AssertEmpty("variants");
        await Db.AssertEmpty("stock_entries");
    }
}

using Catalogo.Web.Support;
using Catalogo.Web.Tests.Support;

namespace Catalogo.Web.Tests;

/// <summary>Port of <c>rust/tests/api_sales.rs</c>.</summary>
public sealed class ApiSalesTests(AppFactory app) : AppTest(app)
{
    private static Task<int> Product(string code, string name, int packSize, int boxSize) =>
        Db.Insert("products", new { code, name, brand = "Marca", category = "Mercería", pack_size = packSize, box_size = boxSize });

    private static Task<int> Variant(int product, string label, string price, int stock) =>
        Db.Insert("variants", new { product_id = product, label, price = decimal.Parse(price, System.Globalization.CultureInfo.InvariantCulture), stock });

    private static async Task<int> StockOf(int variant) => (int)(await Db.Scalar("SELECT stock FROM variants WHERE id = $1", variant))!;

    [Fact]
    public async Task a_sale_is_registered_with_its_items_and_stock_is_decremented()
    {
        var thread = await Product("MER-001", "Hilo de coser", 12, 144);
        var red = await Variant(thread, "Rojo", "2.50", 500);
        var pencil = await Product("LIB-001", "Lápiz", 1, 1);
        var graphite = await Variant(pencil, "HB", "0.80", 10);

        var response = await Post("/api/sales", new
        {
            lines = new object[]
            {
                new { variantId = red, unit = "Unidad", quantity = 2 },
                new { variantId = red, unit = "Paquete", quantity = 1 },
                new { variantId = graphite, unit = "Unidad", quantity = 3 },
                new { variantId = red, unit = "Caja", quantity = 2 },
                new { variantId = red, unit = "Unidad", quantity = 1 },
            },
            paymentMethod = "Yape/Plin",
            customerName = "  Ana Torres  ",
            customerDoc = " 12345678 ",
        });

        var saleId = response.Json()!["ticket"]!["id"].Int();
        var sale = (await Db.Rows(
            "SELECT id, created_at, customer_name, customer_doc, payment_method, total::text FROM sales WHERE id = $1", saleId)).Single();

        response.AssertOk().AssertExactJson(new
        {
            ok = true,
            ticket = new
            {
                id = sale[0],
                createdAt = Api.IsoTimestamp((DateTime)sale[1]!),
                customerName = "Ana Torres",
                customerDoc = "12345678",
                paymentMethod = "Yape/Plin",
                total = 759.9,
                items = new object[]
                {
                    new { productName = "Hilo de coser", variantLabel = "Rojo", unit = "Unidad", quantity = 3, unitPrice = 2.5, subtotal = 7.5 },
                    new { productName = "Hilo de coser", variantLabel = "Rojo", unit = "Paquete x12", quantity = 1, unitPrice = 30.0, subtotal = 30.0 },
                    new { productName = "Lápiz", variantLabel = "HB", unit = "Unidad", quantity = 3, unitPrice = 0.8, subtotal = 2.4 },
                    new { productName = "Hilo de coser", variantLabel = "Rojo", unit = "Caja x144", quantity = 2, unitPrice = 360.0, subtotal = 720.0 },
                },
            },
        });

        Assert.Equal("Ana Torres", sale[2]);
        Assert.Equal("12345678", sale[3]);
        Assert.Equal("Yape/Plin", sale[4]);
        Assert.Equal("759.90", sale[5]);

        var items = await Db.Rows(
            "SELECT variant_id, product_name, variant_label, unit, quantity, base_units, unit_price::text, subtotal::text "
            + "FROM sale_items WHERE sale_id = $1 ORDER BY id", saleId);
        Assert.Equal(
            new object?[][]
            {
                [red, "Hilo de coser", "Rojo", "Unidad", 3, 3, "2.50", "7.50"],
                [red, "Hilo de coser", "Rojo", "Paquete x12", 1, 12, "30.00", "30.00"],
                [graphite, "Lápiz", "HB", "Unidad", 3, 3, "0.80", "2.40"],
                [red, "Hilo de coser", "Rojo", "Caja x144", 2, 288, "360.00", "720.00"],
            },
            items);

        Assert.Equal(500 - 3 - 12 - 288, await StockOf(red));
        Assert.Equal(7, await StockOf(graphite));
    }

    [Fact]
    public async Task an_anonymous_cash_sale_stores_null_customer_fields()
    {
        var candle = await Product("VAR-001", "Velas", 1, 1);
        var white = await Variant(candle, "Blanca", "1.20", 5);

        var response = await Post("/api/sales", new
        {
            lines = new object[] { new { variantId = white, unit = "Unidad", quantity = 5 } },
            paymentMethod = "Efectivo",
            customerName = "   ",
            customerDoc = "",
        });

        response.AssertOk().AssertJson(new
        {
            ok = true,
            ticket = new { customerName = (string?)null, customerDoc = (string?)null, paymentMethod = "Efectivo", total = 6.0 },
        });
        await Db.AssertHas("sales", new { customer_name = (string?)null, customer_doc = (string?)null, payment_method = "Efectivo" });
        Assert.Equal(0, await StockOf(white));
    }

    [Fact]
    public async Task a_sale_with_insufficient_stock_is_rejected_and_nothing_is_persisted()
    {
        var thread = await Product("MER-001", "Hilo de coser", 12, 144);
        var red = await Variant(thread, "Rojo", "2.50", 100);
        var blue = await Variant(thread, "Azul", "2.50", 20);

        (await Post("/api/sales", new
        {
            lines = new object[]
            {
                new { variantId = red, unit = "Unidad", quantity = 5 },
                new { variantId = blue, unit = "Paquete", quantity = 1 },
                new { variantId = blue, unit = "Unidad", quantity = 9 },
            },
            paymentMethod = "Efectivo",
        }))
            .AssertBadRequest()
            .AssertExactJson(new { ok = false, error = "Stock insuficiente: Hilo de coser (Azul). Disponible: 20 u." });

        await Db.AssertEmpty("sales");
        await Db.AssertEmpty("sale_items");
        Assert.Equal(100, await StockOf(red));
        Assert.Equal(20, await StockOf(blue));
    }

    [Fact]
    public async Task invalid_sales_are_rejected_with_the_reference_messages()
    {
        var thread = await Product("MER-001", "Hilo de coser", 12, 1);
        var red = await Variant(thread, "Rojo", "2.50", 100);
        var pencil = await Product("LIB-001", "Lápiz", 1, 24);
        var graphite = await Variant(pencil, "HB", "0.80", 100);
        object Line(string unit, object quantity) => new { variantId = red, unit, quantity };
        var tooMany = Enumerable.Range(0, 61).Select(_ => Line("Unidad", 1)).ToArray();

        var cases = new (object Body, string Message)[]
        {
            (new { }, "Agrega al menos un producto."),
            (new { lines = Array.Empty<object>(), paymentMethod = "Efectivo" }, "Agrega al menos un producto."),
            (new { lines = "x", paymentMethod = "Efectivo" }, "Agrega al menos un producto."),
            (new[] { 1, 2 }, "Agrega al menos un producto."),
            (new { lines = tooMany, paymentMethod = "Efectivo" }, "Demasiados ítems en una sola venta."),
            (new { lines = new[] { Line("Unidad", 1) }, paymentMethod = "Tarjeta" }, "Medio de pago no válido."),
            (new { lines = new[] { Line("Unidad", 1) } }, "Medio de pago no válido."),
            (new { lines = new[] { Line("Unidad", 1) }, paymentMethod = "Efectivo", customerDoc = "1234567" },
                "El DNI debe tener 8 dígitos o el RUC 11 dígitos."),
            (new { lines = new[] { Line("Unidad", 1) }, paymentMethod = "Efectivo", customerDoc = "2060123456A" },
                "El DNI debe tener 8 dígitos o el RUC 11 dígitos."),
            (new { lines = new[] { new { variantId = 0, unit = "Unidad", quantity = 1 } }, paymentMethod = "Efectivo" }, "Producto no válido."),
            (new { lines = new[] { new { variantId = "1", unit = "Unidad", quantity = 1 } }, paymentMethod = "Efectivo" }, "Producto no válido."),
            (new { lines = new[] { Line("Docena", 1) }, paymentMethod = "Efectivo" }, "Unidad de venta no válida."),
            (new { lines = new[] { Line("Unidad", 0) }, paymentMethod = "Efectivo" }, "Las cantidades deben ser enteros entre 1 y 1000."),
            (new { lines = new[] { Line("Unidad", 1001) }, paymentMethod = "Efectivo" }, "Las cantidades deben ser enteros entre 1 y 1000."),
            (new { lines = new[] { Line("Unidad", 1.5) }, paymentMethod = "Efectivo" }, "Las cantidades deben ser enteros entre 1 y 1000."),
            (new { lines = new[] { new { variantId = red + graphite + 1000, unit = "Unidad", quantity = 1 } }, paymentMethod = "Efectivo" },
                "Algún producto ya no está disponible."),
            (new { lines = new[] { new { variantId = graphite, unit = "Paquete", quantity = 1 } }, paymentMethod = "Efectivo" },
                "Lápiz no se vende por paquete."),
            (new { lines = new[] { Line("Caja", 1) }, paymentMethod = "Efectivo" }, "Hilo de coser no se vende por caja."),
        };

        foreach (var (body, message) in cases)
        {
            (await Post("/api/sales", body)).AssertBadRequest().AssertExactJson(new { ok = false, error = message });
        }

        await Db.AssertEmpty("sales");
        Assert.Equal(100, await StockOf(red));
        Assert.Equal(100, await StockOf(graphite));
    }

    [Fact]
    public async Task a_whole_number_written_as_a_decimal_is_a_valid_quantity()
    {
        var candle = await Product("VAR-001", "Velas", 1, 1);
        var white = await Variant(candle, "Blanca", "1.20", 5);

        (await SendRaw(HttpMethod.Post, "/api/sales",
            $$"""{ "lines": [{ "variantId": {{white}}, "unit": "Unidad", "quantity": 2.0 }], "paymentMethod": "Efectivo" }"""))
            .AssertOk()
            .AssertJson(new { ok = true, ticket = new { total = 2.4 } });
        Assert.Equal(3, await StockOf(white));
    }

    [Fact]
    public async Task malformed_json_is_a_bad_request()
    {
        foreach (var body in new[] { "{\"lines\": [", "\"just a string\"", "42" })
        {
            (await SendRaw(HttpMethod.Post, "/api/sales", body))
                .AssertBadRequest()
                .AssertExactJson(new { ok = false, error = "Solicitud no válida." });
        }
    }

    [Fact]
    public async Task a_null_sale_line_is_an_internal_error()
    {
        (await Post("/api/sales", new { lines = new object?[] { null }, paymentMethod = "Efectivo" }))
            .AssertStatus(500)
            .AssertExactJson(new { ok = false, error = "Error interno del servidor." });
    }

    [Fact]
    public async Task a_variant_id_beyond_the_integer_column_fails_like_a_database_error()
    {
        (await Post("/api/sales", new
        {
            lines = new object[] { new { variantId = 3_000_000_000L, unit = "Unidad", quantity = 1 } },
            paymentMethod = "Efectivo",
        }))
            .AssertBadRequest()
            .AssertExactJson(new { ok = false, error = "No se pudo registrar la venta. Inténtalo nuevamente." });
        await Db.AssertEmpty("sales");
    }
}

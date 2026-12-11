using System.Globalization;
using Catalogo.Web.Tests.Support;

namespace Catalogo.Web.Tests;

/// <summary>Port of <c>rust/tests/api_routes.rs</c>.</summary>
public sealed class ApiRoutesTests(AppFactory app) : AppTest(app)
{
    private static Task<int> Product(string code, string name) =>
        Db.Insert("products", new { code, name, brand = "Marca", category = "Licores" });

    private static async Task<(int Id, string Label)> Variant(int product, string label, string price, int stock) =>
        (await Db.Insert("variants", new { product_id = product, label, price = decimal.Parse(price, CultureInfo.InvariantCulture), stock }), label);

    private static async Task<int> StockOf((int Id, string Label) variant) =>
        (int)(await Db.Scalar("SELECT stock FROM variants WHERE id = $1", variant.Id))!;

    private static Task<int> ActiveRoute(string name) => Db.Insert("routes", new { name });

    private static Task<int> RouteItem(int route, (int Id, string Label) variant, string name, string price, int quantityOut) =>
        Db.Insert("route_items", new
        {
            route_id = route, variant_id = variant.Id, product_name = name, variant_label = variant.Label,
            unit_price = decimal.Parse(price, CultureInfo.InvariantCulture), quantity_out = quantityOut,
        });

    private static Task<List<object?[]>> RouteItems(int routeId) =>
        Db.Rows("SELECT variant_id, product_name, variant_label, unit_price::text, quantity_out, quantity_returned FROM route_items WHERE route_id = $1 ORDER BY id", routeId);

    private static async Task<object?[]> Route(int id) =>
        (await Db.Rows(
            "SELECT name, status, sale_id, total::text, system_total::text, cash_amount::text, yape_amount::text, closed_at, payment_method FROM routes WHERE id = $1",
            id)).Single();

    // POST /api/routes

    [Fact]
    public async Task a_route_is_dispatched_with_merged_lines_and_stock_leaves_the_shop()
    {
        var beer = await Product("LIC-001", "Cerveza");
        var can = await Variant(beer, "Lata", "4.50", 100);
        var rum = await Product("LIC-002", "Ron");
        var bottle = await Variant(rum, "750 ml", "32", 10);

        var response = await Post("/api/routes", new
        {
            name = "   Ruta Norte con un nombre muy largo que supera los sesenta caracteres permitidos   ",
            lines = new object[]
            {
                new { variantId = bottle.Id, quantity = 2 },
                new { variantId = can.Id, quantity = 24 },
                new { variantId = bottle.Id, quantity = 1 },
            },
        });

        var routeId = response.Json()!["data"]!["routeId"].Int();
        response.AssertOk().AssertExactJson(new { ok = true, data = new { routeId } });

        var route = await Route(routeId);
        Assert.Equal("Ruta Norte con un nombre muy largo que supera los sesenta ca", route[0]);
        Assert.Equal("active", route[1]);
        Assert.Null(route[2]);
        Assert.Null(route[3]);
        Assert.Null(route[7]);

        Assert.Equal(
            new object?[][]
            {
                [can.Id, "Cerveza", "Lata", "4.50", 24, null],
                [bottle.Id, "Ron", "750 ml", "32", 3, null],
            },
            await RouteItems(routeId));
        Assert.Equal(76, await StockOf(can));
        Assert.Equal(7, await StockOf(bottle));
    }

    [Fact]
    public async Task a_route_without_a_name_is_named_after_the_lima_date()
    {
        // 03:00 UTC on January 6th is still January 5th in Lima.
        TravelTo("2026-01-06T03:00:00Z");
        var beer = await Product("LIC-001", "Cerveza");
        var can = await Variant(beer, "Lata", "4.50", 10);

        var response = await Post("/api/routes", new { name = "   ", lines = new object[] { new { variantId = can.Id, quantity = 1 } } });
        response.AssertOk();

        var routeId = response.Json()!["data"]!["routeId"].Int();
        Assert.Equal("Ruta 5/1/2026", (await Route(routeId))[0]);
    }

    [Fact]
    public async Task invalid_dispatches_are_rejected_with_the_reference_messages()
    {
        var beer = await Product("LIC-001", "Cerveza");
        var can = await Variant(beer, "Lata", "4.50", 100);
        object Line(object quantity) => new { variantId = can.Id, quantity };
        var tooMany = Enumerable.Range(0, 201).Select(_ => Line(1)).ToArray();

        var cases = new (object Body, string Message)[]
        {
            (new { }, "Agrega al menos un producto."),
            (new { name = "Ruta", lines = Array.Empty<object>() }, "Agrega al menos un producto."),
            (new { lines = "x" }, "Agrega al menos un producto."),
            (new[] { 1 }, "Agrega al menos un producto."),
            (new { lines = tooMany }, "Demasiados productos en una sola ruta."),
            (new { lines = new[] { new { variantId = 0, quantity = 1 } } }, "Producto no válido."),
            (new { lines = new[] { new { variantId = "1", quantity = 1 } } }, "Producto no válido."),
            (new { lines = new[] { 5 } }, "Producto no válido."),
            (new { lines = new[] { Line(0) } }, "Las cantidades deben ser enteros positivos."),
            (new { lines = new[] { Line(5001) } }, "Las cantidades deben ser enteros positivos."),
            (new { lines = new[] { Line(1.5) } }, "Las cantidades deben ser enteros positivos."),
            (new { lines = new[] { new { variantId = can.Id + 1000, quantity = 1 } } }, "Algún producto ya no está disponible."),
            (new { lines = new[] { Line(60), Line(41) } }, "Stock insuficiente: Cerveza (Lata). Disponible: 100 u."),
        };

        foreach (var (body, message) in cases)
        {
            (await Post("/api/routes", body)).AssertBadRequest().AssertExactJson(new { ok = false, error = message });
        }

        await Db.AssertEmpty("routes");
        await Db.AssertEmpty("route_items");
        Assert.Equal(100, await StockOf(can));
    }

    [Fact]
    public async Task a_second_route_is_rejected_while_one_is_active()
    {
        var beer = await Product("LIC-001", "Cerveza");
        var can = await Variant(beer, "Lata", "4.50", 100);
        await ActiveRoute("Ruta Sur");

        (await Post("/api/routes", new { lines = new object[] { new { variantId = can.Id, quantity = 1 } } }))
            .AssertBadRequest()
            .AssertExactJson(new { ok = false, error = "Ya hay una ruta activa. Ciérrala antes de iniciar otra." });

        await Db.AssertCount("routes", 1);
        await Db.AssertEmpty("route_items");
        Assert.Equal(100, await StockOf(can));
    }

    [Fact]
    public async Task a_dispatch_rejected_on_a_later_line_leaves_no_trace()
    {
        var beer = await Product("LIC-001", "Cerveza");
        var can = await Variant(beer, "Lata", "4.50", 100);
        var rum = await Product("LIC-002", "Ron");
        var bottle = await Variant(rum, "750 ml", "32", 2);

        (await Post("/api/routes", new { lines = new object[] { new { variantId = can.Id, quantity = 10 }, new { variantId = bottle.Id, quantity = 3 } } }))
            .AssertBadRequest()
            .AssertExactJson(new { ok = false, error = "Stock insuficiente: Ron (750 ml). Disponible: 2 u." });

        await Db.AssertEmpty("routes");
        Assert.Equal(100, await StockOf(can));
        Assert.Equal(2, await StockOf(bottle));
    }

    [Fact]
    public async Task a_null_route_line_is_an_internal_error()
    {
        (await Post("/api/routes", new { lines = new object?[] { null } }))
            .AssertStatus(500)
            .AssertExactJson(new { ok = false, error = "Error interno del servidor." });
    }

    [Fact]
    public async Task malformed_json_is_a_bad_request_on_both_route_endpoints()
    {
        foreach (var uri in new[] { "/api/routes", "/api/routes/close" })
        {
            foreach (var body in new[] { "{\"lines\": [", "\"text\"", "7" })
            {
                (await SendRaw(HttpMethod.Post, uri, body))
                    .AssertBadRequest()
                    .AssertExactJson(new { ok = false, error = "Solicitud no válida." });
            }
        }
    }

    // POST /api/routes/close

    [Fact]
    public async Task closing_a_route_records_the_sale_returns_and_payment_split()
    {
        TravelTo("2026-12-10T15:00:00Z");
        var beer = await Product("LIC-001", "Cerveza");
        var can = await Variant(beer, "Lata", "4.50", 76);
        var rum = await Product("LIC-002", "Ron");
        var bottle = await Variant(rum, "750 ml", "32", 7);
        var route = await ActiveRoute("Ruta Norte");
        var cans = await RouteItem(route, can, "Cerveza", "4.50", 24);
        var bottles = await RouteItem(route, bottle, "Ron", "32.00", 3);

        var response = await Post("/api/routes/close", new
        {
            routeId = route,
            collectedTotal = 140.004,
            cashAmount = 100,
            yapeAmount = 40,
            returns = new object[]
            {
                new { itemId = cans, returned = 1 },
                new { itemId = bottles, returned = 1 },
                new { itemId = cans, returned = 4 },
            },
        });

        var saleId = response.Json()!["data"]!["saleId"].Int();
        response.AssertOk().AssertExactJson(new
        {
            ok = true,
            data = new
            {
                routeId = route,
                saleId,
                total = 140.0,
                systemTotal = 154.0,
                cashAmount = 100.0,
                yapeAmount = 40.0,
                unitsSold = 22,
                unitsReturned = 5,
                paymentMethod = "Mixto",
            },
        });

        var closed = await Route(route);
        Assert.Equal("closed", closed[1]);
        Assert.Equal("Mixto", closed[8]);
        Assert.Equal(saleId, closed[2]);
        Assert.Equal("140.00", closed[3]);
        Assert.Equal("154.00", closed[4]);
        Assert.Equal("100.00", closed[5]);
        Assert.Equal("40.00", closed[6]);
        Assert.Equal(Db.At("2026-12-10T15:00:00Z"), closed[7]);

        Assert.Equal(new object?[] { 4, 1 }, (await RouteItems(route)).Select(i => i[5]));
        Assert.Equal(80, await StockOf(can));
        Assert.Equal(8, await StockOf(bottle));

        var sale = (await Db.Rows("SELECT customer_name, customer_doc, payment_method, total::text FROM sales WHERE id = $1", saleId)).Single();
        Assert.Equal(new object?[] { "Ruta Norte", null, "Mixto", "140.00" }, sale);

        Assert.Equal(
            new object?[][]
            {
                [can.Id, "Cerveza", "Lata", "Unidad", 20, 20, "4.50", "90.00"],
                [bottle.Id, "Ron", "750 ml", "Unidad", 2, 2, "32.00", "64.00"],
            },
            await Db.Rows(
                "SELECT variant_id, product_name, variant_label, unit, quantity, base_units, unit_price::text, subtotal::text "
                + "FROM sale_items WHERE sale_id = $1 ORDER BY id", saleId));
    }

    [Fact]
    public async Task the_payment_method_follows_the_payment_split()
    {
        var beer = await Product("LIC-001", "Cerveza");
        var can = await Variant(beer, "Lata", "4.50", 0);

        foreach (var (cash, yape, method) in new[] { (0.0, 9.0, "Yape/Plin"), (9.0, 0.0, "Efectivo") })
        {
            var route = await ActiveRoute("Ruta");
            await RouteItem(route, can, "Cerveza", "4.50", 2);

            (await Post("/api/routes/close", new { routeId = route, collectedTotal = 9, cashAmount = cash, yapeAmount = yape, returns = Array.Empty<object>() }))
                .AssertOk()
                .AssertJson(new { ok = true, data = new { paymentMethod = method, unitsSold = 2, unitsReturned = 0 } });
            Assert.Equal(method, (await Route(route))[8]);
        }
        await Db.AssertCount("sales", 2);
        Assert.Equal(0, await StockOf(can));
    }

    [Fact]
    public async Task a_route_with_everything_returned_closes_without_a_sale()
    {
        var beer = await Product("LIC-001", "Cerveza");
        var can = await Variant(beer, "Lata", "4.50", 0);
        var route = await ActiveRoute("Ruta Norte");
        var cans = await RouteItem(route, can, "Cerveza", "4.50", 6);

        (await Post("/api/routes/close", new
        {
            routeId = route, collectedTotal = 0, cashAmount = 0, yapeAmount = 0,
            returns = new object[] { new { itemId = cans, returned = 6 } },
        }))
            .AssertOk()
            .AssertExactJson(new
            {
                ok = true,
                data = new
                {
                    routeId = route, saleId = (int?)null, total = 0.0, systemTotal = 0.0, cashAmount = 0.0,
                    yapeAmount = 0.0, unitsSold = 0, unitsReturned = 6, paymentMethod = "Efectivo",
                },
            });

        var closed = await Route(route);
        Assert.Equal("closed", closed[1]);
        Assert.Null(closed[2]);
        Assert.Equal("0.00", closed[4]);
        await Db.AssertEmpty("sales");
        Assert.Equal(6, await StockOf(can));
    }

    [Fact]
    public async Task charging_for_a_route_with_nothing_sold_rolls_everything_back()
    {
        var beer = await Product("LIC-001", "Cerveza");
        var can = await Variant(beer, "Lata", "4.50", 0);
        var route = await ActiveRoute("Ruta Norte");
        var cans = await RouteItem(route, can, "Cerveza", "4.50", 6);

        (await Post("/api/routes/close", new
        {
            routeId = route, collectedTotal = 5, cashAmount = 5, yapeAmount = 0,
            returns = new object[] { new { itemId = cans, returned = 6 } },
        }))
            .AssertBadRequest()
            .AssertExactJson(new { ok = false, error = "No hay unidades vendidas: el total cobrado debe ser S/ 0.00." });

        Assert.Equal("active", (await Route(route))[1]);
        Assert.Null((await RouteItems(route))[0][5]);
        Assert.Equal(0, await StockOf(can));
        await Db.AssertEmpty("sales");
    }

    [Fact]
    public async Task returning_more_than_was_dispatched_rolls_everything_back()
    {
        var beer = await Product("LIC-001", "Cerveza");
        var can = await Variant(beer, "Lata", "4.50", 0);
        var rum = await Product("LIC-002", "Ron");
        var bottle = await Variant(rum, "750 ml", "32", 0);
        var route = await ActiveRoute("Ruta Norte");
        var cans = await RouteItem(route, can, "Cerveza", "4.50", 6);
        var bottles = await RouteItem(route, bottle, "Ron", "32", 3);

        (await Post("/api/routes/close", new
        {
            routeId = route, collectedTotal = 0, cashAmount = 0, yapeAmount = 0,
            returns = new object[] { new { itemId = cans, returned = 2 }, new { itemId = bottles, returned = 4 } },
        }))
            .AssertBadRequest()
            .AssertExactJson(new { ok = false, error = "Ron (750 ml): no pueden regresar más de 3 u." });

        var closed = await Route(route);
        Assert.Equal("active", closed[1]);
        Assert.Null(closed[3]);
        Assert.Equal(new object?[] { null, null }, (await RouteItems(route)).Select(i => i[5]));
        Assert.Equal(0, await StockOf(can));
        Assert.Equal(0, await StockOf(bottle));
        await Db.AssertEmpty("sales");
    }

    [Fact]
    public async Task a_closed_or_missing_route_cannot_be_closed()
    {
        var route = await Db.Insert("routes", new { name = "Ruta vieja", status = "closed" });

        foreach (var routeId in new[] { route, route + 1000 })
        {
            (await Post("/api/routes/close", new { routeId, collectedTotal = 0, cashAmount = 0, yapeAmount = 0, returns = Array.Empty<object>() }))
                .AssertBadRequest()
                .AssertExactJson(new { ok = false, error = "Esta ruta ya fue cerrada o no existe." });
        }
        await Db.AssertEmpty("sales");
    }

    [Fact]
    public async Task invalid_closings_are_rejected_with_the_reference_messages()
    {
        var beer = await Product("LIC-001", "Cerveza");
        var can = await Variant(beer, "Lata", "4.50", 0);
        var route = await ActiveRoute("Ruta Norte");
        var cans = await RouteItem(route, can, "Cerveza", "4.50", 6);
        var id = route;
        object Close(object collected, object cash, object yape, object? returns) =>
            new { routeId = id, collectedTotal = collected, cashAmount = cash, yapeAmount = yape, returns };

        const string Amounts = "Los montos deben ser números válidos de 0 o más.";
        const string Returns = "Las cantidades de retorno deben ser enteros de 0 o más.";
        var cases = new (object Body, string Message)[]
        {
            (new { }, "Ruta no válida."),
            (Array.Empty<object>(), "Ruta no válida."),
            (new { routeId = 0 }, "Ruta no válida."),
            (new { routeId = "1" }, "Ruta no válida."),
            (new { routeId = 1.5 }, "Ruta no válida."),
            (new { routeId = id }, Amounts),
            (Close(-1, 0, 0, Array.Empty<object>()), Amounts),
            (Close(1_000_001, 1_000_001, 0, Array.Empty<object>()), Amounts),
            (Close(10, "10", 0, Array.Empty<object>()), Amounts),
            (Close(10, 5, 4.99, Array.Empty<object>()), "Efectivo + Yape debe ser igual al Total Real Cobrado."),
            (Close(10, 10, 0, null), "Datos de retorno no válidos."),
            (Close(10, 10, 0, new { }), "Datos de retorno no válidos."),
            (Close(10, 10, 0, new object[] { new { itemId = cans, returned = -1 } }), Returns),
            (Close(10, 10, 0, new object[] { new { itemId = cans, returned = 1.5 } }), Returns),
            (Close(10, 10, 0, new object[] { new { itemId = "x", returned = 1 } }), Returns),
            (Close(10, 10, 0, new object[] { 5 }), Returns),
        };

        foreach (var (body, message) in cases)
        {
            (await Post("/api/routes/close", body)).AssertBadRequest().AssertExactJson(new { ok = false, error = message });
        }

        Assert.Equal("active", (await Route(route))[1]);
        await Db.AssertEmpty("sales");
    }

    [Fact]
    public async Task a_null_return_entry_is_an_internal_error()
    {
        var route = await ActiveRoute("Ruta Norte");

        (await Post("/api/routes/close", new { routeId = route, collectedTotal = 0, cashAmount = 0, yapeAmount = 0, returns = new object?[] { null } }))
            .AssertStatus(500)
            .AssertExactJson(new { ok = false, error = "Error interno del servidor." });
    }
}

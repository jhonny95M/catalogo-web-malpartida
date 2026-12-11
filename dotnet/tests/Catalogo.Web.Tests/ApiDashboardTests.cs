using System.Globalization;
using Catalogo.Web.Tests.Support;

namespace Catalogo.Web.Tests;

/// <summary>Port of <c>rust/tests/api_dashboard.rs</c>.</summary>
public sealed class ApiDashboardTests(AppFactory app) : AppTest(app)
{
    private static decimal Money(string value) => decimal.Parse(value, CultureInfo.InvariantCulture);

    private static Task<int> Product(string code, string name, string category, string? image) =>
        Db.Insert("products", new { code, name, brand = "Marca", category, image });

    private static Task<int> Variant(int product, string label, int stock) =>
        Db.Insert("variants", new { product_id = product, label, price = Money("1"), stock });

    private static Task<int> Sale(string createdAt, string paymentMethod, string total) =>
        Db.Insert("sales", new { payment_method = paymentMethod, total = Money(total), created_at = Db.At(createdAt) });

    private static Task<int> Item(int sale, int variantId, string name, int units, string subtotal) =>
        Db.Insert("sale_items", new
        {
            sale_id = sale, variant_id = variantId, product_name = name, variant_label = "-", unit = "Unidad",
            quantity = units, base_units = units, unit_price = Money("1"), subtotal = Money(subtotal),
        });

    private static Task<int> ClosedRoute(int? saleId, string closedAt, string[] amounts) =>
        Db.Insert("routes", new
        {
            name = "Ruta", status = "closed", sale_id = saleId, total = Money(amounts[0]), system_total = Money(amounts[1]),
            cash_amount = Money(amounts[2]), yape_amount = Money(amounts[3]), closed_at = Db.At(closedAt),
        });

    private static object Point(string key, string label, double cash, double yape) => new { key, label, cash, yape };

    private static object Range(string key, string from, string to, string bucket) => new { key, from, to, bucket };

    [Fact]
    public async Task an_empty_shop_gets_the_current_lima_week_with_zeroes()
    {
        TravelTo("2026-12-10T15:00:00Z");

        (await Get("/api/dashboard")).AssertOk().AssertExactJson(new
        {
            range = Range("week", "2026-12-07", "2026-12-13", "day"),
            data = new
            {
                summary = new { tickets = 0, total = 0.0, cash = 0.0, yape = 0.0 },
                previousTotal = 0.0,
                discounts = new { total = 0.0, routes = 0, surcharges = 0.0 },
                series = new[]
                {
                    Point("2026-12-07", "lun 7", 0.0, 0.0),
                    Point("2026-12-08", "mar 8", 0.0, 0.0),
                    Point("2026-12-09", "mié 9", 0.0, 0.0),
                    Point("2026-12-10", "jue 10", 0.0, 0.0),
                    Point("2026-12-11", "vie 11", 0.0, 0.0),
                    Point("2026-12-12", "sáb 12", 0.0, 0.0),
                    Point("2026-12-13", "dom 13", 0.0, 0.0),
                },
                topProducts = Array.Empty<object>(),
                lowStock = new { items = Array.Empty<object>(), low = 0, @out = 0 },
            },
        });
    }

    [Fact]
    public async Task ranges_are_resolved_like_the_reference()
    {
        TravelTo("2026-12-10T15:00:00Z");
        var currentMonthSoFar = Range("custom", "2026-12-01", "2026-12-10", "day");

        var cases = new (string Query, object Expected)[]
        {
            ("", Range("week", "2026-12-07", "2026-12-13", "day")),
            ("?range=year", Range("week", "2026-12-07", "2026-12-13", "day")),
            ("?range=month", Range("month", "2026-12-01", "2026-12-31", "week")),
            ("?range=month&range=custom", Range("month", "2026-12-01", "2026-12-31", "week")),
            ("?range=custom", currentMonthSoFar),
            ("?range=custom&from=2026-02-30&to=10-12-2026", currentMonthSoFar),
            ("?range=custom&from=0050-01-01&to=", currentMonthSoFar),
            ("?range=custom&from=%202026-12-03", currentMonthSoFar),
            ("?range=cus%74om&from=2026-12-0%33&to=2026-12-05", Range("custom", "2026-12-03", "2026-12-05", "day")),
            ("?range=custom&from=2026-12-20&to=2026-12-01", Range("custom", "2026-12-01", "2026-12-20", "day")),
            ("?range=custom&from=2026-01-01&to=2026-02-02", Range("custom", "2026-01-01", "2026-02-02", "week")),
            ("?range=custom&from=2026-01-01&to=2026-07-01", Range("custom", "2026-01-01", "2026-07-01", "month")),
            ("?range=custom&from=2020-01-01&to=2026-12-10", Range("custom", "2025-12-09", "2026-12-10", "month")),
        };

        foreach (var (query, expected) in cases)
        {
            var response = (await Get($"/api/dashboard{query}")).AssertOk();
            JsonAssert.Exact(expected, response.Json()!["range"]);
        }
    }

    [Fact]
    public async Task buckets_are_labelled_by_week_and_by_month()
    {
        TravelTo("2026-12-10T15:00:00Z");

        var month = (await Get("/api/dashboard?range=month")).Json()!;
        var keys = month["data"]!["series"]!.AsArray()
            .Select(p => (p!["key"]!.GetValue<string>(), p["label"]!.GetValue<string>()))
            .ToList();
        Assert.Equal(
            [
                ("2026-11-30", "Sem 30 nov."),
                ("2026-12-07", "Sem 7 dic."),
                ("2026-12-14", "Sem 14 dic."),
                ("2026-12-21", "Sem 21 dic."),
                ("2026-12-28", "Sem 28 dic."),
            ],
            keys);

        var year = (await Get("/api/dashboard?range=custom&from=2025-12-09&to=2026-12-10")).Json()!;
        var labels = year["data"]!["series"]!.AsArray().Select(p => p!["label"]!.GetValue<string>()).ToList();
        Assert.Equal(
            [
                "dic. 25", "ene. 26", "feb. 26", "mar. 26", "abr. 26", "may. 26", "jun. 26", "jul. 26", "ago. 26",
                "set. 26", "oct. 26", "nov. 26", "dic. 26",
            ],
            labels);
    }

    [Fact]
    public async Task the_week_aggregates_sales_by_lima_day_with_routes_top_products_and_low_stock()
    {
        // 04:30 UTC on December 8th is 23:30 on Monday December 7th in Lima.
        TravelTo("2026-12-08T04:30:00Z");
        var thread = await Product("MER-001", "Hilo", "Mercería", "/products/hilo.png");
        var red = await Variant(thread, "Rojo", 100);
        var blue = await Variant(thread, "Azul", 10);
        var beer = await Product("BEB-001", "Cerveza", "Bebidas", null);
        var can = await Variant(beer, "Lata", 3);
        var candle = await Product("VAR-001", "Velas", "Varios", null);
        var white = await Variant(candle, "Blanca", 0);

        var lateMonday = await Sale("2026-12-08T04:30:00Z", "Efectivo", "50");
        await Item(lateMonday, red, "Hilo", 10, "50");
        var lateSunday = await Sale("2026-12-07T04:59:00Z", "Yape/Plin", "20");
        await Item(lateSunday, can, "Cerveza", 4, "20");
        var routeSale = await Sale("2026-12-07T15:00:00Z", "Mixto", "30");
        await Item(routeSale, can, "Cerveza", 2, "34");
        await ClosedRoute(routeSale, "2026-12-07T15:00:00Z", ["30", "34", "10", "20"]);
        await ClosedRoute(null, "2026-12-09T15:00:00Z", ["12", "10", "12", "0"]);
        var wednesday = await Sale("2026-12-09T20:00:00Z", "Yape/Plin", "12.5");
        await Item(wednesday, white + 1000, "Producto borrado", 5, "12.5");
        var nextMonday = await Sale("2026-12-14T06:00:00Z", "Efectivo", "99");
        await Item(nextMonday, red, "Hilo", 1, "99");

        var allRevenue = 50.0 + 34.0 + 12.5;
        (await Get("/api/dashboard?range=week")).AssertOk().AssertExactJson(new
        {
            range = Range("week", "2026-12-07", "2026-12-13", "day"),
            data = new
            {
                summary = new { tickets = 3, total = 92.5, cash = 60.0, yape = 32.5 },
                previousTotal = 20.0,
                discounts = new { total = 4.0, routes = 1, surcharges = 2.0 },
                series = new[]
                {
                    Point("2026-12-07", "lun 7", 60.0, 20.0),
                    Point("2026-12-08", "mar 8", 0.0, 0.0),
                    Point("2026-12-09", "mié 9", 0.0, 12.5),
                    Point("2026-12-10", "jue 10", 0.0, 0.0),
                    Point("2026-12-11", "vie 11", 0.0, 0.0),
                    Point("2026-12-12", "sáb 12", 0.0, 0.0),
                    Point("2026-12-13", "dom 13", 0.0, 0.0),
                },
                topProducts = new object[]
                {
                    new
                    {
                        id = (int?)thread, name = "Hilo", image = (string?)"/products/hilo.png", units = 10, revenue = 50.0,
                        category = "Mercería", share = 50.0 / allRevenue,
                    },
                    new
                    {
                        id = (int?)beer, name = "Cerveza", image = (string?)null, units = 2, revenue = 34.0,
                        category = "Varios", share = 34.0 / allRevenue,
                    },
                    new
                    {
                        id = (int?)null, name = "Producto borrado", image = (string?)null, units = 5, revenue = 12.5,
                        category = "Varios", share = 12.5 / allRevenue,
                    },
                },
                lowStock = new
                {
                    items = new object[]
                    {
                        new { name = "Velas", label = "Blanca", stock = 0, variantId = white, category = "Varios" },
                        new { name = "Cerveza", label = "Lata", stock = 3, variantId = can, category = "Varios" },
                        new { name = "Hilo", label = "Azul", stock = 10, variantId = blue, category = "Mercería" },
                    },
                    low = 2,
                    @out = 1,
                },
            },
        });
    }

    [Fact]
    public async Task the_month_compares_with_the_same_elapsed_days_before_it()
    {
        TravelTo("2026-12-10T15:00:00Z");
        await Sale("2026-12-01T17:00:00Z", "Efectivo", "10");
        await Sale("2026-12-15T17:00:00Z", "Yape/Plin", "7.25");
        await Sale("2026-11-21T17:00:00Z", "Efectivo", "3");
        await Sale("2026-11-20T17:00:00Z", "Efectivo", "1000");

        var body = (await Get("/api/dashboard?range=month")).AssertOk().Json()!;

        JsonAssert.Exact(3.0, body["data"]!["previousTotal"]);
        JsonAssert.Exact(new { tickets = 2, total = 17.25, cash = 10.0, yape = 7.25 }, body["data"]!["summary"]);
        JsonAssert.Exact(
            new[]
            {
                Point("2026-11-30", "Sem 30 nov.", 10.0, 0.0),
                Point("2026-12-07", "Sem 7 dic.", 0.0, 0.0),
                Point("2026-12-14", "Sem 14 dic.", 0.0, 7.25),
                Point("2026-12-21", "Sem 21 dic.", 0.0, 0.0),
                Point("2026-12-28", "Sem 28 dic.", 0.0, 0.0),
            },
            body["data"]!["series"]);
    }
}

using Catalogo.Web.Tests.Support;

namespace Catalogo.Web.Tests;

/// <summary>Port of <c>rust/tests/pages_route_dashboard.rs</c>.</summary>
public sealed class PagesRouteDashboardTests(AppFactory app) : AppTest(app)
{
    private const string DashboardTitle = "Dashboard de ventas — Inv. Malpartida";

    [Fact]
    public async Task the_street_route_page_renders_with_its_title_and_no_active_route()
    {
        var (rum, bottle) = await PagesPosInventoryTests.CreateRum();

        var response = await Get("/ruta");

        response.AssertOk()
            .AssertInertia()
            .Component("StreetRoute/Index")
            .HasCount("products", 1)
            .EqualsAt("products.0.id", rum)
            .EqualsAt("products.0.variants.0.id", bottle)
            .EqualsAt("activeRoute", null);
        Assert.Equal("Control de Ventas de Calle y Ruta — Inv. Malpartida", response.Title());
    }

    [Fact]
    public async Task the_street_route_page_receives_the_active_route_like_the_api()
    {
        var (_, bottle) = await PagesPosInventoryTests.CreateRum();
        var route = await Db.Insert("routes", new { name = "Ruta Belén", status = "active", created_at = Db.At("2026-12-02T15:04:05.123Z") });
        var item = await Db.Insert("route_items", new
        {
            route_id = route, variant_id = bottle, product_name = "Ron Cartavio", variant_label = "750 ml", unit_price = 28.00m, quantity_out = 4,
        });

        var expected = new
        {
            id = route,
            name = "Ruta Belén",
            createdAt = "2026-12-02T15:04:05.123Z",
            items = new object[]
            {
                new { id = item, variantId = bottle, productName = "Ron Cartavio", variantLabel = "750 ml", unitPrice = 28.0, quantityOut = 4 },
            },
        };

        (await Get("/ruta")).AssertOk().AssertInertia().Component("StreetRoute/Index").EqualsAt("activeRoute", expected);
        (await Get("/api/routes/active")).AssertOk().AssertExactJson(expected);
    }

    [Fact]
    public async Task the_dashboard_page_renders_the_current_week_by_default()
    {
        TravelTo("2026-12-10T15:00:00Z");

        var response = await Get("/dashboard");

        response.AssertOk()
            .AssertInertia()
            .Component("Dashboard/Index")
            .EqualsAt("range", new { key = "week", from = "2026-12-07", to = "2026-12-13", bucket = "day" })
            .HasCount("data.series", 7)
            .EqualsAt("data.summary", new { tickets = 0, total = 0.0, cash = 0.0, yape = 0.0 })
            .Missing("products");
        Assert.Equal(DashboardTitle, response.Title());
    }

    [Fact]
    public async Task the_dashboard_page_receives_the_same_range_and_data_as_the_api()
    {
        TravelTo("2026-12-10T15:00:00Z");
        await PagesPosInventoryTests.CreateRum();

        foreach (var query in new[] { "?range=month", "?range=custom&from=2026-12-01&to=2026-12-05", "?range=custom&from=bad" })
        {
            var api = (await Get($"/api/dashboard{query}")).AssertOk().Json()!;

            var response = await Get($"/dashboard{query}");
            response.AssertOk()
                .AssertInertia()
                .Component("Dashboard/Index")
                .EqualsAt("range", api["range"])
                .EqualsAt("data", api["data"]);
            Assert.Equal(DashboardTitle, response.Title());
        }

        (await Get("/dashboard?range=month")).AssertInertia()
            .EqualsAt("range", new { key = "month", from = "2026-12-01", to = "2026-12-31", bucket = "week" });
    }
}

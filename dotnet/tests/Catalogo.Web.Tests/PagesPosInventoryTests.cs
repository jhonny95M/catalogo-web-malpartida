using Catalogo.Web.Tests.Support;

namespace Catalogo.Web.Tests;

/// <summary>Port of <c>rust/tests/pages_pos_inventory.rs</c>.</summary>
public sealed class PagesPosInventoryTests(AppFactory app) : AppTest(app)
{
    internal static async Task<(int Rum, int Bottle)> CreateRum()
    {
        var rum = await Db.Insert("products", new
        {
            code = "LIC-001", name = "Ron Cartavio", brand = "Cartavio", category = "Licores", image = "/products/ron.png",
            variant_type = "Tamaño", discount = (int?)null, rating = 4.2m, reviews = 3, delivery = (string?)null, pack_size = 1, box_size = 12,
        });
        var bottle = await Db.Insert("variants", new { product_id = rum, label = "750 ml", swatch = (string?)null, price = 28.00m, stock = 5 });
        return (rum, bottle);
    }

    private static object RumJson(int rum, int bottle) => new object[]
    {
        new
        {
            id = rum, code = "LIC-001", name = "Ron Cartavio", brand = "Cartavio",
            category = "Licores", image = "/products/ron.png", variantType = "Tamaño",
            discount = (int?)null, rating = 4.2, reviews = 3, delivery = (string?)null, packSize = 1, boxSize = 12,
            variants = new object[] { new { id = bottle, label = "750 ml", swatch = (string?)null, price = 28.0, stock = 5 } },
        },
    };

    [Fact]
    public async Task the_pos_page_renders_with_its_title_and_products()
    {
        var (rum, bottle) = await CreateRum();

        var response = await Get("/pos");

        response.AssertOk().AssertInertia().Component("Pos/Index").EqualsAt("products", RumJson(rum, bottle));
        Assert.Equal("POS · Ventas mostrador — Inv. Malpartida", response.Title());
    }

    [Fact]
    public async Task the_pos_page_receives_an_empty_product_list()
    {
        (await Get("/pos")).AssertOk().AssertInertia().Component("Pos/Index").HasCount("products", 0);
    }

    [Fact]
    public async Task the_inventory_page_renders_with_its_title_and_products()
    {
        var (rum, bottle) = await CreateRum();

        var response = await Get("/inventario");

        response.AssertOk().AssertInertia().Component("Inventory/Index").EqualsAt("products", RumJson(rum, bottle));
        Assert.Equal("Inventario y stock — Inv. Malpartida", response.Title());
    }

    [Fact]
    public async Task the_inventory_page_receives_an_empty_product_list()
    {
        (await Get("/inventario")).AssertOk().AssertInertia().Component("Inventory/Index").HasCount("products", 0);
    }
}

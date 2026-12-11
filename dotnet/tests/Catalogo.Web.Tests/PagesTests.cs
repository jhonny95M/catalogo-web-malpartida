using Catalogo.Web.Tests.Support;

namespace Catalogo.Web.Tests;

/// <summary>Port of <c>rust/tests/pages.rs</c>.</summary>
public sealed class PagesTests(AppFactory app) : AppTest(app)
{
    private static async Task<(int Thread, int Red)> CreateThread()
    {
        var thread = await Db.Insert("products", new
        {
            code = "MER-001", name = "Hilo de coser", brand = "Gütermann", category = "Mercería", image = "/products/hilo.png",
            variant_type = "Color", discount = 10, rating = 4.5m, reviews = 12, delivery = "Delivery hoy", pack_size = 12, box_size = 144,
        });
        var red = await Db.Insert("variants", new { product_id = thread, label = "Rojo", swatch = "#ff0000", price = 2.50m, stock = 40 });
        return (thread, red);
    }

    [Fact]
    public async Task the_catalog_page_renders_with_its_title()
    {
        var response = await Get("/");

        response.AssertOk().AssertInertia().Component("Catalog/Index");
        Assert.Equal("Inversiones Malpartida — Mercería, Librería y Licores en San Martín de Pangoa", response.Title());
    }

    [Fact]
    public async Task the_catalog_page_receives_the_products_like_the_api()
    {
        var (thread, red) = await CreateThread();

        (await Get("/")).AssertOk().AssertInertia().Component("Catalog/Index").EqualsAt("products", new object[]
        {
            new
            {
                id = thread, code = "MER-001", name = "Hilo de coser", brand = "Gütermann",
                category = "Mercería", image = "/products/hilo.png", variantType = "Color",
                discount = 10, rating = 4.5, reviews = 12, delivery = "Delivery hoy", packSize = 12, boxSize = 144,
                variants = new object[] { new { id = red, label = "Rojo", swatch = "#ff0000", price = 2.5, stock = 40 } },
            },
        });
    }

    [Fact]
    public async Task the_catalog_page_receives_an_empty_product_list()
    {
        (await Get("/")).AssertOk().AssertInertia().HasCount("products", 0);
    }

    [Fact]
    public async Task the_quote_page_renders_with_its_title_and_products()
    {
        var (thread, red) = await CreateThread();

        var response = await Get("/carrito");

        response.AssertOk()
            .AssertInertia()
            .Component("Quote/Index")
            .HasCount("products", 1)
            .EqualsAt("products.0.id", thread)
            .EqualsAt("products.0.variants.0.id", red);
        Assert.Equal("Cotizador y carrito — Inv. Malpartida", response.Title());
    }

    [Fact]
    public async Task unknown_pages_render_not_found()
    {
        (await Get("/no-existe")).AssertNotFound();
    }
}

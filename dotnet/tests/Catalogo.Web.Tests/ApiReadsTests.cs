using Catalogo.Web.Tests.Support;

namespace Catalogo.Web.Tests;

/// <summary>Port of <c>rust/tests/api_reads.rs</c>.</summary>
public sealed class ApiReadsTests(AppFactory app) : AppTest(app)
{
    private static readonly object NotFound = new { ok = false, error = "Recurso no encontrado." };

    [Fact]
    public async Task products_are_listed_with_their_variants_in_id_order()
    {
        var thread = await Db.Insert("products", new
        {
            code = "MER-001", name = "Hilo de coser", brand = "Gütermann", category = "Mercería", image = "/products/hilo.png",
            variant_type = "Color", discount = 10, rating = 4.5m, reviews = 12, delivery = "Hoy", pack_size = 12, box_size = 144,
        });
        var red = await Db.Insert("variants", new { product_id = thread, label = "Rojo", swatch = "#ff0000", price = 2.50m, stock = 40 });
        var blue = await Db.Insert("variants", new { product_id = thread, label = "Azul", swatch = (string?)null, price = 3m, stock = 0 });
        var candle = await Db.Insert("products", new
        {
            code = "VAR-001", name = "Velas", brand = "Luz", category = "Varios", image = (string?)null, variant_type = "Tamaño",
            discount = (int?)null, rating = 0m, reviews = 0, delivery = (string?)null, pack_size = 1, box_size = 1,
        });

        (await Get("/api/products")).AssertOk().AssertExactJson(new object[]
        {
            new
            {
                id = thread, code = "MER-001", name = "Hilo de coser", brand = "Gütermann",
                category = "Mercería", image = "/products/hilo.png", variantType = "Color",
                discount = 10, rating = 4.5, reviews = 12, delivery = "Hoy", packSize = 12, boxSize = 144,
                variants = new object[]
                {
                    new { id = red, label = "Rojo", swatch = "#ff0000", price = 2.5, stock = 40 },
                    new { id = blue, label = "Azul", swatch = (string?)null, price = 3.0, stock = 0 },
                },
            },
            new
            {
                id = candle, code = "VAR-001", name = "Velas", brand = "Luz", category = "Varios",
                image = (string?)null, variantType = "Tamaño", discount = (int?)null, rating = 0.0, reviews = 0,
                delivery = (string?)null, packSize = 1, boxSize = 1, variants = Array.Empty<object>(),
            },
        });
    }

    [Fact]
    public async Task there_is_no_active_route_by_default()
    {
        (await Get("/api/routes/active")).AssertOk().AssertExactJson(null);
    }

    [Fact]
    public async Task the_latest_active_route_is_returned_with_its_items()
    {
        var closed = await Db.Insert("routes", new { name = "Ruta cerrada", status = "closed", created_at = Db.At("2026-12-01T10:00:00Z") });
        var active = await Db.Insert("routes", new { name = "Ruta Sur", status = "active", created_at = Db.At("2026-12-02T15:04:05.123Z") });
        var item = await Db.Insert("route_items", new
        {
            route_id = active, variant_id = 7, product_name = "Hilo de coser", variant_label = "Rojo", unit_price = 2.50m, quantity_out = 24,
        });
        await Db.Insert("route_items", new
        {
            route_id = closed, variant_id = 7, product_name = "Hilo de coser", variant_label = "Rojo", unit_price = 2.50m, quantity_out = 3,
        });

        (await Get("/api/routes/active")).AssertOk().AssertExactJson(new
        {
            id = active,
            name = "Ruta Sur",
            createdAt = "2026-12-02T15:04:05.123Z",
            items = new object[]
            {
                new { id = item, variantId = 7, productName = "Hilo de coser", variantLabel = "Rojo", unitPrice = 2.5, quantityOut = 24 },
            },
        });
    }

    [Fact]
    public async Task unknown_api_resources_return_a_json_not_found()
    {
        (await Get("/api/no-existe")).AssertNotFound().AssertExactJson(NotFound);
    }

    [Fact]
    public async Task wrong_methods_on_api_paths_return_the_json_not_found()
    {
        foreach (var path in new[] { "/api/sales", "/api/stock-entries", "/api/products/1", "/api/routes", "/api/routes/close" })
        {
            (await Get(path)).AssertNotFound().AssertExactJson(NotFound);
        }
        (await Delete("/api/products/1")).AssertNotFound().AssertExactJson(NotFound);
        (await Patch("/api/products/1")).AssertNotFound().AssertExactJson(NotFound);
    }

    [Fact]
    public async Task wrong_methods_on_read_only_api_paths_return_the_json_not_found()
    {
        foreach (var path in new[] { "/api/dashboard", "/api/routes/active" })
        {
            (await Post(path, new { })).AssertNotFound().AssertExactJson(NotFound);
            (await Delete(path)).AssertNotFound().AssertExactJson(NotFound);
        }
    }
}

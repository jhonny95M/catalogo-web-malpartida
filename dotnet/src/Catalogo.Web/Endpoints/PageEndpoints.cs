using Catalogo.Web.Actions;
using Npgsql;

namespace Catalogo.Web.Endpoints;

/// <summary>The Inertia pages, with the same components, props and titles as <c>rust/</c>.</summary>
public static class PageEndpoints
{
    public static void MapPages(this IEndpointRouteBuilder app)
    {
        app.MapGet("/", async (NpgsqlDataSource db, CancellationToken ct) =>
            Page("Catalog/Index", "Inversiones Malpartida — Mercería, Librería y Licores en San Martín de Pangoa",
                new InertiaProps { ["products"] = await Catalog.Products(db, ct) }));

        app.MapGet("/carrito", async (NpgsqlDataSource db, CancellationToken ct) =>
            Page("Quote/Index", "Cotizador y carrito — Inv. Malpartida",
                new InertiaProps { ["products"] = await Catalog.Products(db, ct) }));

        app.MapGet("/pos", async (NpgsqlDataSource db, CancellationToken ct) =>
            Page("Pos/Index", "POS · Ventas mostrador — Inv. Malpartida",
                new InertiaProps { ["products"] = await Catalog.Products(db, ct) }));

        app.MapGet("/inventario", async (NpgsqlDataSource db, CancellationToken ct) =>
            Page("Inventory/Index", "Inventario y stock — Inv. Malpartida",
                new InertiaProps { ["products"] = await Catalog.Products(db, ct) }));

        app.MapGet("/ruta", async (NpgsqlDataSource db, CancellationToken ct) =>
            Page("StreetRoute/Index", "Control de Ventas de Calle y Ruta — Inv. Malpartida",
                new InertiaProps
                {
                    ["products"] = await Catalog.Products(db, ct),
                    ["activeRoute"] = await Catalog.ActiveRoute(db, ct),
                }));

        app.MapGet("/dashboard", async (HttpRequest request, Dashboard dashboard, CancellationToken ct) =>
        {
            var range = dashboard.Range(request.Query);
            return Page("Dashboard/Index", "Dashboard de ventas — Inv. Malpartida",
                new InertiaProps { ["range"] = range, ["data"] = await dashboard.Load(range, ct) });
        });
    }

    private static InertiaResult Page(string component, string title, InertiaProps props) =>
        Render(component, props).WithHead(head => head.Title(title));
}

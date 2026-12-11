using System.Text.Json;
using Catalogo.Web.Actions;
using Catalogo.Web.Support;
using Npgsql;

namespace Catalogo.Web.Endpoints;

/// <summary>The shop's JSON API, with the same paths, bodies and error contract as the other implementations.</summary>
public static class ApiEndpoints
{
    private static readonly string[] AllMethods = ["GET", "POST", "PUT", "PATCH", "DELETE"];

    public static void MapApi(this IEndpointRouteBuilder app)
    {
        var api = app.MapGroup("/api");

        api.MapGet("/products", async (NpgsqlDataSource db, CancellationToken ct) => Results.Json(await Catalog.Products(db, ct)));
        // Without an active route the body is the JSON literal null; Results.Json(null) would send an empty body.
        api.MapGet("/routes/active", async (NpgsqlDataSource db, CancellationToken ct) =>
            await Catalog.ActiveRoute(db, ct) is { } route ? Results.Json(route) : Results.Text("null", "application/json"));
        api.MapGet("/dashboard", async (HttpRequest request, Dashboard dashboard, ILoggerFactory loggers, CancellationToken ct) =>
        {
            try
            {
                var range = dashboard.Range(request.Query);
                return Results.Json(new { range, data = await dashboard.Load(range, ct) });
            }
            catch (Exception exception) when (exception is not OperationCanceledException)
            {
                loggers.CreateLogger("Catalogo.Web.Api").LogError(exception, "GET /api/dashboard failed");
                return Api.InternalError();
            }
        });

        api.MapPost("/sales", (HttpRequest request, Sales sales) =>
            Write(request, async body => new { ok = true, ticket = await sales.Register(body) }));
        api.MapPost("/products", (HttpRequest request, Inventory inventory) =>
            Write(request, async body => { await inventory.Create(body); return new { ok = true }; }));
        api.MapPut("/products/{id}", (string id, HttpRequest request, Inventory inventory) =>
            Write(request, async body => { await inventory.Update(id, body); return new { ok = true }; }));
        api.MapPost("/stock-entries", (HttpRequest request, Inventory inventory) =>
            Write(request, async body => { await inventory.AddStockEntry(body); return new { ok = true }; }));
        api.MapPost("/routes", (HttpRequest request, StreetRoutes routes) =>
            Write(request, async body => new { ok = true, data = await routes.Dispatch(body) }));
        api.MapPost("/routes/close", (HttpRequest request, StreetRoutes routes) =>
            Write(request, async body => new { ok = true, data = await routes.Close(body) }));

        // ASP.NET answers a known path with an unused method with 405; the shop API answers every unknown
        // method/path pair with its JSON 404, like the Node servers.
        foreach (var (path, used) in new (string, string[])[]
        {
            ("/products", ["GET", "POST"]),
            ("/products/{id}", ["PUT"]),
            ("/dashboard", ["GET"]),
            ("/routes/active", ["GET"]),
            ("/sales", ["POST"]),
            ("/stock-entries", ["POST"]),
            ("/routes", ["POST"]),
            ("/routes/close", ["POST"]),
        })
        {
            api.MapMethods(path, AllMethods.Except(used), Api.NotFound);
        }
        api.MapFallback(Api.NotFound);
    }

    private static async Task<IResult> Write<T>(HttpRequest request, Func<JsonElement?, Task<T>> action)
    {
        var (body, rejection) = await Api.ReadBody(request);
        if (rejection is not null)
        {
            return rejection;
        }

        try
        {
            return Results.Json(await action(body));
        }
        catch (ActionException failure)
        {
            return Api.Error(failure.Status, failure.Message);
        }
    }
}

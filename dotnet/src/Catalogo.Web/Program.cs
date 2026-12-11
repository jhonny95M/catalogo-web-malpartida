using Catalogo.Web.Actions;
using Catalogo.Web.Endpoints;
using Catalogo.Web.Support;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.WebUtilities;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddSingleton(_ => Database.CreateDataSource(builder.Configuration));
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<Sales>();
builder.Services.AddSingleton<Inventory>();
builder.Services.AddSingleton<StreetRoutes>();
builder.Services.AddSingleton<Dashboard>();

builder.Services.AddInertia(options =>
{
    // laravel-vite-plugin writes the manifest at the build root.
    options.Vite.ManifestPath = "wwwroot/build/manifest.json";
    options.Ssr.Mode = builder.Configuration.GetValue<bool>("INERTIA_SSR") ? SsrMode.Preferred : SsrMode.Disabled;
    options.Ssr.BundlePath = "bootstrap/ssr/app.js";
    // Renders in flight per SSR server before falling back to client rendering (Inertia.Net default 8; 0 = no limit,
    // every page waits for its server render like the Rust app does).
    if (builder.Configuration.GetValue<int?>("INERTIA_SSR_MAX_ACTIVE") is { } maxActive)
    {
        options.Ssr.Concurrency.MaxActive = maxActive;
    }
});

var app = builder.Build();

// Unhandled failures: the API answers with its JSON 500, pages with the Error component.
app.UseExceptionHandler(new ExceptionHandlerOptions
{
    ExceptionHandler = context =>
    {
        var error = context.Features.Get<IExceptionHandlerFeature>()?.Error;
        context.RequestServices.GetRequiredService<ILoggerFactory>()
            .CreateLogger("Catalogo.Web")
            .LogError(error, "Unhandled exception on {Path}", context.Request.Path);

        return context.Request.Path.StartsWithSegments("/api")
            ? Api.InternalError().ExecuteAsync(context)
            : ErrorPage(StatusCodes.Status500InternalServerError).ExecuteAsync(context);
    },
});

app.UseStaticFiles();
app.UseInertia();

app.MapGet("/up", () => Results.Ok());
app.MapApi();
app.MapPages();
app.MapFallback(() => ErrorPage(StatusCodes.Status404NotFound));

app.Run();

static IResult ErrorPage(int status) => new StatusResult(
    status,
    Render("Error", new InertiaProps
    {
        ["error"] = new InertiaProps { ["status"] = status, ["message"] = ReasonPhrases.GetReasonPhrase(status) },
    }));

/// <summary>Renders <paramref name="Inner"/> with <paramref name="Status"/> as the response status.</summary>
internal sealed record StatusResult(int Status, IResult Inner) : IResult
{
    public Task ExecuteAsync(HttpContext httpContext)
    {
        httpContext.Response.OnStarting(() =>
        {
            httpContext.Response.StatusCode = Status;
            return Task.CompletedTask;
        });
        return Inner.ExecuteAsync(httpContext);
    }
}

public partial class Program;

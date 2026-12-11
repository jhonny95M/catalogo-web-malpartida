using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Npgsql;

[assembly: Xunit.v3.Parallelization(Mode = Xunit.Sdk.ParallelMode.None)]
[assembly: AssemblyFixture(typeof(Catalogo.Web.Tests.Support.AppFactory))]

namespace Catalogo.Web.Tests.Support;

/// <summary>A clock the tests can freeze, like <c>app.travel_to</c> in the Rust tests.</summary>
public sealed class TestClock : TimeProvider
{
    public DateTimeOffset? Now { get; set; }

    public override DateTimeOffset GetUtcNow() => Now ?? base.GetUtcNow();
}

/// <summary>The app wired to the test database, without SSR, and with a controllable clock.</summary>
public sealed class AppFactory : WebApplicationFactory<Program>
{
    public TestClock Clock { get; } = new();

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.UseSetting("ConnectionStrings:Catalogo", TestDatabase.ConnectionString);
        builder.UseSetting("INERTIA_SSR", "false");
        builder.ConfigureServices(services =>
        {
            // Whatever the environment says, the app only ever reaches the test database.
            services.RemoveAll<NpgsqlDataSource>();
            services.AddSingleton(_ => NpgsqlDataSource.Create(TestDatabase.ConnectionString));
            services.RemoveAll<TimeProvider>();
            services.AddSingleton<TimeProvider>(Clock);
        });
    }
}

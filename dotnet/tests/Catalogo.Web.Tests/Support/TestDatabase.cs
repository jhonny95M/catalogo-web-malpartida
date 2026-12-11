using Catalogo.Web.Support;
using Npgsql;

namespace Catalogo.Web.Tests.Support;

/// <summary>
/// The dedicated test database. Tests never touch the shared <c>catalogo</c> database: they use
/// <c>catalogo_dotnet_test</c> (or <c>TEST_DATABASE_URL</c>), created on demand from <c>db/init/01-schema.sql</c>.
/// </summary>
public static class TestDatabase
{
    private const string DefaultUrl = "postgres://catalogo:catalogo@127.0.0.1:5432/catalogo_dotnet_test";
    private const string SharedDatabase = "catalogo";

    private static readonly string[] Tables = ["products", "variants", "sales", "sale_items", "routes", "route_items", "stock_entries"];
    private static readonly SemaphoreSlim Gate = new(1, 1);
    private static bool ready;

    public static string ConnectionString { get; } = Resolve();

    private static string Resolve()
    {
        var url = Environment.GetEnvironmentVariable("TEST_DATABASE_URL") is { Length: > 0 } custom ? custom : DefaultUrl;
        var connectionString = Database.FromUrl(url)!;
        if (new NpgsqlConnectionStringBuilder(connectionString).Database == SharedDatabase)
        {
            throw new InvalidOperationException("Tests never use the shared catalogo database; point TEST_DATABASE_URL elsewhere.");
        }
        return connectionString;
    }

    /// <summary>Creates the database when it is missing and applies the idempotent shared schema, once per run.</summary>
    public static async Task EnsureCreated()
    {
        await Gate.WaitAsync();
        try
        {
            if (ready)
            {
                return;
            }

            var target = new NpgsqlConnectionStringBuilder(ConnectionString);
            var admin = new NpgsqlConnectionStringBuilder(ConnectionString) { Database = "postgres", Pooling = false };
            await using (var connection = new NpgsqlConnection(admin.ConnectionString))
            {
                await connection.OpenAsync();
                await using var exists = new NpgsqlCommand("SELECT 1 FROM pg_database WHERE datname = $1", connection);
                exists.Parameters.AddWithValue(target.Database!);
                if (await exists.ExecuteScalarAsync() is null)
                {
                    var name = "\"" + target.Database!.Replace("\"", "\"\"") + "\"";
                    await using var create = new NpgsqlCommand($"CREATE DATABASE {name}", connection);
                    await create.ExecuteNonQueryAsync();
                }
            }

            await using (var connection = new NpgsqlConnection(ConnectionString))
            {
                await connection.OpenAsync();
                await using var schema = new NpgsqlCommand(await File.ReadAllTextAsync(SchemaPath()), connection);
                await schema.ExecuteNonQueryAsync();
            }

            ready = true;
        }
        finally
        {
            Gate.Release();
        }
    }

    public static async Task Truncate()
    {
        await using var connection = new NpgsqlConnection(ConnectionString);
        await connection.OpenAsync();
        await using var truncate = new NpgsqlCommand($"TRUNCATE {string.Join(", ", Tables)} RESTART IDENTITY", connection);
        await truncate.ExecuteNonQueryAsync();
    }

    private static string SchemaPath()
    {
        for (var directory = new DirectoryInfo(AppContext.BaseDirectory); directory is not null; directory = directory.Parent)
        {
            var candidate = Path.Combine(directory.FullName, "db", "init", "01-schema.sql");
            if (File.Exists(candidate))
            {
                return candidate;
            }
        }
        throw new FileNotFoundException("db/init/01-schema.sql was not found above the test output directory.");
    }
}

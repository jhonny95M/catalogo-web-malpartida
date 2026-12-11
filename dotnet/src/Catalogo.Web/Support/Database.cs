using Npgsql;

namespace Catalogo.Web.Support;

public static class Database
{
    /// <summary>
    /// The shared PostgreSQL database: <c>ConnectionStrings:Catalogo</c>, or a <c>postgres://user:pass@host:port/db</c>
    /// URL in <c>DATABASE_URL</c> like the other implementations use.
    /// </summary>
    public static NpgsqlDataSource CreateDataSource(IConfiguration configuration)
    {
        var connectionString = configuration.GetConnectionString("Catalogo")
            ?? FromUrl(configuration["DATABASE_URL"])
            ?? throw new InvalidOperationException("Set DATABASE_URL or ConnectionStrings:Catalogo.");

        return NpgsqlDataSource.Create(connectionString);
    }

    public static string? FromUrl(string? url)
    {
        if (string.IsNullOrWhiteSpace(url))
        {
            return null;
        }

        var uri = new Uri(url);
        if (uri.Scheme is not ("postgres" or "postgresql"))
        {
            throw new InvalidOperationException("DATABASE_URL must be a postgres:// URL.");
        }

        var credentials = uri.UserInfo.Split(':', 2);
        var builder = new NpgsqlConnectionStringBuilder
        {
            Host = uri.Host,
            Port = uri.IsDefaultPort || uri.Port <= 0 ? 5432 : uri.Port,
            Database = Uri.UnescapeDataString(uri.AbsolutePath.TrimStart('/')),
            Username = Uri.UnescapeDataString(credentials[0]),
            Password = credentials.Length > 1 ? Uri.UnescapeDataString(credentials[1]) : null,
        };
        return builder.ConnectionString;
    }
}

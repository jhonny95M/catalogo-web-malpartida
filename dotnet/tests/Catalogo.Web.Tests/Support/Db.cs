using Npgsql;

namespace Catalogo.Web.Tests.Support;

/// <summary>Direct access to the test database for seeding rows and asserting on what was persisted.</summary>
public static class Db
{
    /// <summary>Inserts a row whose columns are the properties of <paramref name="values"/>; omitted columns take their defaults.</summary>
    public static async Task<int> Insert(string table, object values)
    {
        var columns = values.GetType().GetProperties().Select(p => (p.Name, Value: p.GetValue(values))).ToList();
        var sql = $"INSERT INTO {table} ({string.Join(", ", columns.Select(c => c.Name))}) "
            + $"VALUES ({string.Join(", ", columns.Select((_, i) => $"${i + 1}"))}) RETURNING id";
        return (int)(await Scalar(sql, columns.Select(c => c.Value).ToArray()))!;
    }

    public static async Task<object?> Scalar(string sql, params object?[] args)
    {
        await using var connection = await Open();
        await using var command = Command(connection, sql, args);
        var value = await command.ExecuteScalarAsync();
        return value is DBNull ? null : value;
    }

    /// <summary>Every row of the query, with SQL nulls as <c>null</c>.</summary>
    public static async Task<List<object?[]>> Rows(string sql, params object?[] args)
    {
        await using var connection = await Open();
        await using var command = Command(connection, sql, args);
        await using var reader = await command.ExecuteReaderAsync();
        var rows = new List<object?[]>();
        while (await reader.ReadAsync())
        {
            var row = new object?[reader.FieldCount];
            for (var i = 0; i < row.Length; i++)
            {
                row[i] = reader.IsDBNull(i) ? null : reader.GetValue(i);
            }
            rows.Add(row);
        }
        return rows;
    }

    public static async Task<long> Count(string table) => (long)(await Scalar($"SELECT count(*) FROM {table}"))!;

    public static async Task AssertCount(string table, long expected) => Assert.Equal(expected, await Count(table));

    public static Task AssertEmpty(string table) => AssertCount(table, 0);

    /// <summary>Like <c>assert_database_has</c>: some row matches every column of <paramref name="where"/>.</summary>
    public static async Task AssertHas(string table, object where)
    {
        var columns = where.GetType().GetProperties().Select(p => (p.Name, Value: p.GetValue(where))).ToList();
        var args = new List<object?>();
        var conditions = columns.Select(column =>
        {
            if (column.Value is null)
            {
                return $"{column.Name} IS NULL";
            }
            args.Add(column.Value);
            return $"{column.Name} = ${args.Count}";
        });
        var sql = $"SELECT count(*) FROM {table} WHERE {string.Join(" AND ", conditions)}";
        Assert.True((long)(await Scalar(sql, args.ToArray()))! > 0, $"No row in {table} matches {sql}.");
    }

    public static DateTime At(string time) =>
        DateTime.Parse(time, System.Globalization.CultureInfo.InvariantCulture, System.Globalization.DateTimeStyles.AdjustToUniversal | System.Globalization.DateTimeStyles.AssumeUniversal);

    private static async Task<NpgsqlConnection> Open()
    {
        var connection = new NpgsqlConnection(TestDatabase.ConnectionString);
        await connection.OpenAsync();
        return connection;
    }

    private static NpgsqlCommand Command(NpgsqlConnection connection, string sql, object?[] args)
    {
        var command = new NpgsqlCommand(sql, connection);
        foreach (var arg in args)
        {
            command.Parameters.Add(new NpgsqlParameter { Value = arg ?? DBNull.Value });
        }
        return command;
    }
}

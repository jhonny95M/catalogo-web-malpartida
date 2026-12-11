using Catalogo.Web.Support;
using Npgsql;

namespace Catalogo.Web.Actions;

public sealed record DashboardData(
    Summary Summary,
    double PreviousTotal,
    Discounts Discounts,
    List<SeriesPoint> Series,
    List<TopProduct> TopProducts,
    LowStock LowStock);

public sealed record Summary(int Tickets, double Total, double Cash, double Yape);

public sealed record Discounts(double Total, int Routes, double Surcharges);

public sealed record SeriesPoint(string Key, string Label, double Cash, double Yape);

public sealed record TopProduct(int? Id, string Name, string? Image, int Units, double Revenue, string Category, double Share);

public sealed record LowStock(List<LowStockItem> Items, int Low, int Out);

public sealed record LowStockItem(string Name, string Label, int Stock, int VariantId, string Category);

/// <summary>The dashboard loader, ported from the reference's <c>server/data/dashboard-data.ts</c>.</summary>
public sealed class Dashboard(NpgsqlDataSource db, TimeProvider clock)
{
    private const int LowStockThreshold = 10;

    private const string CashSum =
        """
        coalesce(sum(case
            when r.cash_amount is not null then r.cash_amount
            when s.payment_method = 'Efectivo' then s.total
            else 0 end), 0)::float8
        """;

    private const string YapeSum =
        """
        coalesce(sum(case
            when r.yape_amount is not null then r.yape_amount
            when s.payment_method <> 'Efectivo' then s.total
            else 0 end), 0)::float8
        """;

    private const string SalesInRange = "(s.created_at at time zone 'America/Lima')::date between @from::date and @to::date";

    /// <summary>Resolves the range from the query string, with dates in Lima.</summary>
    public DateRange Range(IQueryCollection query)
    {
        static string? First(IQueryCollection query, string name) => query.TryGetValue(name, out var values) ? values[0] : null;

        return DateRanges.Resolve(First(query, "range"), First(query, "from"), First(query, "to"), DateRanges.TodayInLima(clock));
    }

    /// <summary>KPIs, series, top products and low stock for <paramref name="range"/>.</summary>
    public async Task<DashboardData> Load(DateRange range, CancellationToken cancellationToken = default)
    {
        var today = DateRanges.TodayInLima(clock);
        var previous = DateRanges.PreviousPeriod(range, today);
        await using var connection = await db.OpenConnectionAsync(cancellationToken);

        return new DashboardData(
            await SummaryFor(connection, range.From, range.To, cancellationToken),
            (await SummaryFor(connection, previous.From, previous.To, cancellationToken)).Total,
            await DiscountsFor(connection, range.From, range.To, cancellationToken),
            await Series(connection, range, cancellationToken),
            await TopProducts(connection, range.From, range.To, cancellationToken),
            await LowStockItems(connection, cancellationToken));
    }

    private static string ToCategory(string value) => value is "Mercería" or "Librería" or "Licores" ? value : "Varios";

    private static NpgsqlCommand Command(NpgsqlConnection connection, string sql, string from, string to)
    {
        var command = new NpgsqlCommand(sql, connection);
        command.Parameters.AddWithValue("from", from);
        command.Parameters.AddWithValue("to", to);
        return command;
    }

    private static async Task<Summary> SummaryFor(NpgsqlConnection connection, string from, string to, CancellationToken cancellationToken)
    {
        await using var command = Command(connection,
            $"""
            select count(*)::int, coalesce(sum(s.total), 0)::float8, {CashSum}, {YapeSum}
            from sales s
            left join routes r on r.sale_id = s.id
            where {SalesInRange}
            """, from, to);
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        await reader.ReadAsync(cancellationToken);
        return new Summary(reader.GetInt32(0), reader.GetDouble(1), reader.GetDouble(2), reader.GetDouble(3));
    }

    private static async Task<Discounts> DiscountsFor(NpgsqlConnection connection, string from, string to, CancellationToken cancellationToken)
    {
        await using var command = Command(connection,
            """
            select
                coalesce(sum(greatest(r.system_total - r.total, 0)), 0)::float8,
                (count(*) filter (where r.system_total > r.total))::int,
                coalesce(sum(greatest(r.total - r.system_total, 0)), 0)::float8
            from routes r
            where r.status = 'closed'
                and r.system_total is not null
                and (r.closed_at at time zone 'America/Lima')::date between @from::date and @to::date
            """, from, to);
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        await reader.ReadAsync(cancellationToken);
        return new Discounts(reader.GetDouble(0), reader.GetInt32(1), reader.GetDouble(2));
    }

    private static async Task<List<SeriesPoint>> Series(NpgsqlConnection connection, DateRange range, CancellationToken cancellationToken)
    {
        var rows = new Dictionary<string, (double Cash, double Yape)>();
        await using (var command = Command(connection,
            $"""
            select
                to_char(date_trunc(@bucket::text, s.created_at at time zone 'America/Lima'), 'YYYY-MM-DD'),
                {CashSum}, {YapeSum}
            from sales s
            left join routes r on r.sale_id = s.id
            where {SalesInRange}
            group by 1
            """, range.From, range.To))
        {
            command.Parameters.AddWithValue("bucket", range.Bucket);
            await using var reader = await command.ExecuteReaderAsync(cancellationToken);
            while (await reader.ReadAsync(cancellationToken))
            {
                rows[reader.GetString(0)] = (reader.GetDouble(1), reader.GetDouble(2));
            }
        }

        return DateRanges.BucketKeys(range)
            .Select(key =>
            {
                var (cash, yape) = rows.GetValueOrDefault(key);
                return new SeriesPoint(key, DateRanges.BucketLabel(key, range.Bucket), cash, yape);
            })
            .ToList();
    }

    private static async Task<List<TopProduct>> TopProducts(NpgsqlConnection connection, string from, string to, CancellationToken cancellationToken)
    {
        await using var command = Command(connection,
            $"""
            select
                p.id,
                coalesce(p.name, max(si.product_name)),
                coalesce(p.category, 'Varios'),
                p.image,
                sum(si.base_units)::int as units,
                sum(si.subtotal)::float8 as revenue,
                (sum(sum(si.subtotal)) over ())::float8
            from sale_items si
            join sales s on s.id = si.sale_id
            left join variants v on v.id = si.variant_id
            left join products p on p.id = v.product_id
            where {SalesInRange}
            group by p.id, p.name, p.category, p.image
            order by revenue desc, units desc
            limit 8
            """, from, to);
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);

        var products = new List<TopProduct>();
        while (await reader.ReadAsync(cancellationToken))
        {
            var revenue = reader.GetDouble(5);
            var allRevenue = reader.GetDouble(6);
            products.Add(new TopProduct(
                reader.IsDBNull(0) ? null : reader.GetInt32(0),
                reader.GetString(1),
                reader.IsDBNull(3) ? null : reader.GetString(3),
                reader.GetInt32(4),
                revenue,
                ToCategory(reader.GetString(2)),
                allRevenue > 0 ? revenue / allRevenue : 0));
        }
        return products;
    }

    private static async Task<LowStock> LowStockItems(NpgsqlConnection connection, CancellationToken cancellationToken)
    {
        await using var command = new NpgsqlCommand(
            """
            select v.id, p.name, v.label, v.stock, p.category
            from variants v
            join products p on p.id = v.product_id
            where v.stock <= @threshold
            order by v.stock asc, p.name asc
            """, connection);
        command.Parameters.AddWithValue("threshold", LowStockThreshold);
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);

        var items = new List<LowStockItem>();
        while (await reader.ReadAsync(cancellationToken))
        {
            items.Add(new LowStockItem(reader.GetString(1), reader.GetString(2), reader.GetInt32(3), reader.GetInt32(0), ToCategory(reader.GetString(4))));
        }
        return new LowStock(items, items.Count(item => item.Stock > 0), items.Count(item => item.Stock <= 0));
    }
}

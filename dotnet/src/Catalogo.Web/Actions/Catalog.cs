using Catalogo.Web.Support;
using Npgsql;

namespace Catalogo.Web.Actions;

public sealed record ProductJson(
    int Id,
    string Code,
    string Name,
    string Brand,
    string Category,
    string? Image,
    string VariantType,
    int? Discount,
    double Rating,
    int Reviews,
    string? Delivery,
    int PackSize,
    int BoxSize,
    List<VariantJson> Variants);

public sealed record VariantJson(int Id, string Label, string? Swatch, double Price, int Stock);

public sealed record ActiveRoute(int Id, string Name, string CreatedAt, List<ActiveRouteItem> Items);

public sealed record ActiveRouteItem(int Id, int VariantId, string ProductName, string VariantLabel, double UnitPrice, int QuantityOut);

public static class Catalog
{
    /// <summary>Catalog products with their variants, in id order: the <c>/api/products</c> payload and the pages' <c>products</c> prop.</summary>
    public static async Task<List<ProductJson>> Products(NpgsqlDataSource db, CancellationToken cancellationToken = default)
    {
        await using var connection = await db.OpenConnectionAsync(cancellationToken);

        var variants = new Dictionary<int, List<VariantJson>>();
        await using (var command = new NpgsqlCommand(
            "select id, product_id, label, swatch, price, stock from variants order by id", connection))
        await using (var reader = await command.ExecuteReaderAsync(cancellationToken))
        {
            while (await reader.ReadAsync(cancellationToken))
            {
                var productId = reader.GetInt32(1);
                if (!variants.TryGetValue(productId, out var list))
                {
                    variants[productId] = list = [];
                }
                list.Add(new VariantJson(
                    reader.GetInt32(0),
                    reader.GetString(2),
                    reader.IsDBNull(3) ? null : reader.GetString(3),
                    Api.Money(reader.GetDecimal(4)),
                    reader.GetInt32(5)));
            }
        }

        var products = new List<ProductJson>();
        await using (var command = new NpgsqlCommand(
            """
            select id, code, name, brand, category, image, variant_type, discount, rating, reviews, delivery, pack_size, box_size
            from products order by id
            """, connection))
        await using (var reader = await command.ExecuteReaderAsync(cancellationToken))
        {
            while (await reader.ReadAsync(cancellationToken))
            {
                var id = reader.GetInt32(0);
                products.Add(new ProductJson(
                    id,
                    reader.GetString(1),
                    reader.GetString(2),
                    reader.GetString(3),
                    reader.GetString(4),
                    reader.IsDBNull(5) ? null : reader.GetString(5),
                    reader.GetString(6),
                    reader.IsDBNull(7) ? null : reader.GetInt32(7),
                    Api.Money(reader.GetDecimal(8)),
                    reader.GetInt32(9),
                    reader.IsDBNull(10) ? null : reader.GetString(10),
                    reader.GetInt32(11),
                    reader.GetInt32(12),
                    variants.GetValueOrDefault(id) ?? []));
            }
        }

        return products;
    }

    /// <summary>The route currently on the street, shared by <c>/api/routes/active</c> and the <c>/ruta</c> page.</summary>
    public static async Task<ActiveRoute?> ActiveRoute(NpgsqlDataSource db, CancellationToken cancellationToken = default)
    {
        await using var connection = await db.OpenConnectionAsync(cancellationToken);

        int id;
        string name;
        DateTime createdAt;
        await using (var command = new NpgsqlCommand(
            "select id, name, created_at from routes where status = 'active' order by created_at desc limit 1", connection))
        await using (var reader = await command.ExecuteReaderAsync(cancellationToken))
        {
            if (!await reader.ReadAsync(cancellationToken))
            {
                return null;
            }
            (id, name, createdAt) = (reader.GetInt32(0), reader.GetString(1), reader.GetDateTime(2));
        }

        var items = new List<ActiveRouteItem>();
        await using (var command = new NpgsqlCommand(
            """
            select id, variant_id, product_name, variant_label, unit_price, quantity_out
            from route_items where route_id = @route order by id
            """, connection))
        {
            command.Parameters.AddWithValue("route", id);
            await using var reader = await command.ExecuteReaderAsync(cancellationToken);
            while (await reader.ReadAsync(cancellationToken))
            {
                items.Add(new ActiveRouteItem(
                    reader.GetInt32(0),
                    reader.GetInt32(1),
                    reader.GetString(2),
                    reader.GetString(3),
                    Api.Money(reader.GetDecimal(4)),
                    reader.GetInt32(5)));
            }
        }

        return new ActiveRoute(id, name, Api.IsoTimestamp(createdAt), items);
    }
}

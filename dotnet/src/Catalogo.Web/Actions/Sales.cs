using System.Text.Json;
using Catalogo.Web.Support;
using Npgsql;
using static Catalogo.Web.Actions.ActionSupport;

namespace Catalogo.Web.Actions;

public sealed record SaleTicket(
    int Id,
    string CreatedAt,
    string? CustomerName,
    string? CustomerDoc,
    string PaymentMethod,
    double Total,
    List<TicketItem> Items);

public sealed record TicketItem(string ProductName, string VariantLabel, string Unit, long Quantity, double UnitPrice, double Subtotal);

/// <summary>One line of a sale about to be stored.</summary>
public sealed record NewSaleItem(
    int VariantId,
    string ProductName,
    string VariantLabel,
    string Unit,
    long Quantity,
    long BaseUnits,
    double UnitPrice,
    double Subtotal);

public sealed class Sales(NpgsqlDataSource db, ILogger<Sales> logger)
{
    private static readonly string[] PaymentMethods = ["Efectivo", "Yape/Plin"];

    private sealed record SaleLine(double VariantId, string Unit, long Quantity)
    {
        public long Quantity { get; set; } = Quantity;
    }

    private sealed record LockedVariant(int Id, string Label, decimal Price, int Stock, string ProductName, int PackSize, int BoxSize);

    /// <summary>Registers a sale and takes its units out of stock in one transaction.</summary>
    public async Task<SaleTicket> Register(JsonElement? input)
    {
        if (Input.Array(input.Get("lines")) is not { Count: > 0 } lines)
        {
            throw ActionException.Invalid("Agrega al menos un producto.");
        }
        if (lines.Count > 60)
        {
            throw ActionException.Invalid("Demasiados ítems en una sola venta.");
        }
        if (Input.OneOf(input.Get("paymentMethod"), PaymentMethods) is not { } paymentMethod)
        {
            throw ActionException.Invalid("Medio de pago no válido.");
        }

        var customerName = NullIfEmpty(Input.Text(input.Get("customerName"), 80));
        var customerDoc = NullIfEmpty(Input.Text(input.Get("customerDoc")));
        if (customerDoc is not null && !IsDocument(customerDoc))
        {
            throw ActionException.Invalid("El DNI debe tener 8 dígitos o el RUC 11 dígitos.");
        }

        var merged = MergeLines(lines);

        return await InTransaction(db, logger, "No se pudo registrar la venta. Inténtalo nuevamente.", async (connection, transaction) =>
        {
            var items = await PriceLines(connection, transaction, merged);
            var total = RoundMoney(items.Sum(item => item.Subtotal));
            var (saleId, createdAt) = await InsertSale(connection, transaction, customerName, customerDoc, paymentMethod, total, items);

            return new SaleTicket(
                saleId,
                Api.IsoTimestamp(createdAt),
                customerName,
                customerDoc,
                paymentMethod,
                total,
                items.Select(item => new TicketItem(item.ProductName, item.VariantLabel, item.Unit, item.Quantity, item.UnitPrice, item.Subtotal)).ToList());
        });
    }

    /// <summary>Stores a sale and its items; callers run it inside their own transaction.</summary>
    public static async Task<(int Id, DateTime CreatedAt)> InsertSale(
        NpgsqlConnection connection,
        NpgsqlTransaction transaction,
        string? customerName,
        string? customerDoc,
        string paymentMethod,
        double total,
        IReadOnlyList<NewSaleItem> items)
    {
        int saleId;
        DateTime createdAt;
        await using (var command = Command(connection, transaction,
            """
            insert into sales (customer_name, customer_doc, payment_method, total)
            values (@name, @doc, @method, @total) returning id, created_at
            """,
            ("name", customerName), ("doc", customerDoc), ("method", paymentMethod), ("total", FixedMoney(total))))
        await using (var reader = await command.ExecuteReaderAsync())
        {
            await reader.ReadAsync();
            (saleId, createdAt) = (reader.GetInt32(0), reader.GetDateTime(1));
        }

        foreach (var item in items)
        {
            await using var command = Command(connection, transaction,
                """
                insert into sale_items (sale_id, variant_id, product_name, variant_label, unit, quantity, base_units, unit_price, subtotal)
                values (@sale, @variant, @product, @label, @unit, @quantity, @base, @price, @subtotal)
                """,
                ("sale", saleId), ("variant", item.VariantId), ("product", item.ProductName), ("label", item.VariantLabel),
                ("unit", item.Unit), ("quantity", ToInt32(item.Quantity)), ("base", ToInt32(item.BaseUnits)),
                ("price", FixedMoney(item.UnitPrice)), ("subtotal", FixedMoney(item.Subtotal)));
            await command.ExecuteNonQueryAsync();
        }

        return (saleId, createdAt);
    }

    /// <summary>Validates every line and adds up repeated variant and unit pairs, keeping their first position.</summary>
    private static List<SaleLine> MergeLines(List<JsonElement?> lines)
    {
        var merged = new List<SaleLine>();
        foreach (var line in lines)
        {
            // The reference reads `line.variantId` without a guard, so a `null` line is a server error.
            if (line.IsNull())
            {
                throw ActionException.Internal();
            }
            if (Input.Integer(line.Get("variantId")) is not (> 0 and var variantId))
            {
                throw ActionException.Invalid("Producto no válido.");
            }
            if (Input.OneOf(line.Get("unit"), SaleUnits) is not { } unit)
            {
                throw ActionException.Invalid("Unidad de venta no válida.");
            }
            if (Input.IntIn(line.Get("quantity"), 1, 1000) is not { } quantity)
            {
                throw ActionException.Invalid("Las cantidades deben ser enteros entre 1 y 1000.");
            }

            var existing = merged.Find(l => l.VariantId == variantId && l.Unit == unit);
            if (existing is not null)
            {
                existing.Quantity += quantity;
            }
            else
            {
                merged.Add(new SaleLine(variantId, unit, quantity));
            }
        }
        return merged;
    }

    /// <summary>Locks the sold variants, prices each line, and takes the units out of stock.</summary>
    private static async Task<List<NewSaleItem>> PriceLines(NpgsqlConnection connection, NpgsqlTransaction transaction, List<SaleLine> lines)
    {
        var ids = lines.Select(line => ToInt32((long)line.VariantId)).Distinct().ToArray();

        var rows = new Dictionary<int, LockedVariant>();
        await using (var command = Command(connection, transaction,
            """
            select v.id, v.label, v.price, v.stock, p.name, p.pack_size, p.box_size
            from variants v join products p on p.id = v.product_id
            where v.id = any(@ids)
            for update of v
            """,
            ("ids", ids)))
        await using (var reader = await command.ExecuteReaderAsync())
        {
            while (await reader.ReadAsync())
            {
                var row = new LockedVariant(
                    reader.GetInt32(0), reader.GetString(1), reader.GetDecimal(2), reader.GetInt32(3),
                    reader.GetString(4), reader.GetInt32(5), reader.GetInt32(6));
                rows[row.Id] = row;
            }
        }
        if (rows.Count != ids.Length)
        {
            throw new RejectedException("Algún producto ya no está disponible.");
        }

        var needed = new List<(int Id, long Units)>();
        var items = new List<NewSaleItem>();
        foreach (var line in lines)
        {
            var id = (int)line.VariantId;
            var variant = rows[id];
            var factor = UnitFactor(variant.PackSize, variant.BoxSize, line.Unit);
            if (line.Unit != "Unidad" && factor <= 1)
            {
                throw new RejectedException($"{variant.ProductName} no se vende por {line.Unit.ToLowerInvariant()}.");
            }

            var unitPrice = RoundMoney(Api.Money(variant.Price) * factor);
            var baseUnits = (long)factor * line.Quantity;
            var index = needed.FindIndex(entry => entry.Id == id);
            if (index >= 0)
            {
                needed[index] = (id, needed[index].Units + baseUnits);
            }
            else
            {
                needed.Add((id, baseUnits));
            }

            items.Add(new NewSaleItem(
                id,
                variant.ProductName,
                variant.Label,
                line.Unit == "Unidad" ? line.Unit : $"{line.Unit} x{factor}",
                line.Quantity,
                baseUnits,
                unitPrice,
                RoundMoney(unitPrice * line.Quantity)));
        }

        foreach (var (id, units) in needed)
        {
            var variant = rows[id];
            if (units > variant.Stock)
            {
                throw new RejectedException($"Stock insuficiente: {variant.ProductName} ({variant.Label}). Disponible: {variant.Stock} u.");
            }
        }
        foreach (var (id, units) in needed)
        {
            await using var command = Command(connection, transaction,
                "update variants set stock = stock - @units where id = @id", ("units", ToInt32(units)), ("id", id));
            await command.ExecuteNonQueryAsync();
        }

        return items;
    }

    /// <summary>A DNI has 8 digits and a RUC 11.</summary>
    private static bool IsDocument(string doc) => doc.Length is 8 or 11 && doc.All(char.IsAsciiDigit);

    private static string? NullIfEmpty(string value) => value.Length == 0 ? null : value;
}

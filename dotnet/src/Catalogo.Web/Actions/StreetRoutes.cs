using System.Text.Json;
using Catalogo.Web.Support;
using Npgsql;
using static Catalogo.Web.Actions.ActionSupport;

namespace Catalogo.Web.Actions;

public sealed record Dispatched(int RouteId);

public sealed record RouteClosing(
    int RouteId,
    int? SaleId,
    double Total,
    double SystemTotal,
    double CashAmount,
    double YapeAmount,
    long UnitsSold,
    long UnitsReturned,
    string PaymentMethod);

/// <summary>Street routes, ported from the reference's <c>server/actions/routes.ts</c>.</summary>
public sealed class StreetRoutes(NpgsqlDataSource db, TimeProvider clock, ILogger<StreetRoutes> logger)
{
    private const double MaxQuantity = 5000;
    private const double MaxAmount = 1_000_000;

    private sealed record LockedVariant(int Id, string Label, decimal Price, int Stock, string ProductName, int Quantity);

    /// <summary>Takes the listed units out of stock and opens the shop's single active route.</summary>
    public async Task<Dispatched> Dispatch(JsonElement? input)
    {
        var name = Input.Text(input.Get("name"), 60);
        if (Input.Array(input.Get("lines")) is not { Count: > 0 } lines)
        {
            throw ActionException.Invalid("Agrega al menos un producto.");
        }
        if (lines.Count > 200)
        {
            throw ActionException.Invalid("Demasiados productos en una sola ruta.");
        }

        var merged = new List<(double VariantId, long Quantity)>();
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
            if (Input.IntIn(line.Get("quantity"), 1, MaxQuantity) is not { } quantity)
            {
                throw ActionException.Invalid("Las cantidades deben ser enteros positivos.");
            }
            var index = merged.FindIndex(entry => entry.VariantId == variantId);
            if (index >= 0)
            {
                merged[index] = (variantId, merged[index].Quantity + quantity);
            }
            else
            {
                merged.Add((variantId, quantity));
            }
        }

        var routeId = await InTransaction(db, logger, "No se pudo registrar la salida. Inténtalo nuevamente.", async (connection, transaction) =>
        {
            await using (var active = Command(connection, transaction, "select id from routes where status = 'active' limit 1 for update"))
            {
                if (await active.ExecuteScalarAsync() is not null)
                {
                    throw new RejectedException("Ya hay una ruta activa. Ciérrala antes de iniciar otra.");
                }
            }

            var wanted = merged.Select(entry => (Id: ToInt32((long)entry.VariantId), Quantity: ToInt32(entry.Quantity))).ToList();
            var rows = new List<LockedVariant>();
            await using (var command = Command(connection, transaction,
                """
                select v.id, v.label, v.price, v.stock, p.name
                from variants v join products p on p.id = v.product_id
                where v.id = any(@ids)
                order by v.id
                for update of v
                """,
                ("ids", wanted.Select(entry => entry.Id).ToArray())))
            await using (var reader = await command.ExecuteReaderAsync())
            {
                while (await reader.ReadAsync())
                {
                    var id = reader.GetInt32(0);
                    rows.Add(new LockedVariant(
                        id, reader.GetString(1), reader.GetDecimal(2), reader.GetInt32(3), reader.GetString(4),
                        wanted.First(entry => entry.Id == id).Quantity));
                }
            }
            if (rows.Count != wanted.Count)
            {
                throw new RejectedException("Algún producto ya no está disponible.");
            }

            foreach (var row in rows.Where(row => row.Quantity > row.Stock))
            {
                throw new RejectedException($"Stock insuficiente: {row.ProductName} ({row.Label}). Disponible: {row.Stock} u.");
            }

            int routeId;
            await using (var insert = Command(connection, transaction,
                "insert into routes (name) values (@name) returning id", ("name", name.Length == 0 ? DefaultName() : name)))
            {
                routeId = (int)(await insert.ExecuteScalarAsync())!;
            }

            foreach (var row in rows)
            {
                await using var command = Command(connection, transaction,
                    "update variants set stock = stock - @quantity where id = @id", ("quantity", row.Quantity), ("id", row.Id));
                await command.ExecuteNonQueryAsync();
            }
            foreach (var row in rows)
            {
                await using var command = Command(connection, transaction,
                    """
                    insert into route_items (route_id, variant_id, product_name, variant_label, unit_price, quantity_out)
                    values (@route, @variant, @product, @label, @price, @quantity)
                    """,
                    ("route", routeId), ("variant", row.Id), ("product", row.ProductName), ("label", row.Label),
                    ("price", row.Price), ("quantity", row.Quantity));
                await command.ExecuteNonQueryAsync();
            }

            return routeId;
        });

        return new Dispatched(routeId);
    }

    /// <summary>Closes the active route: restocks returns, records what was sold as one sale, and stores the payment split.</summary>
    public async Task<RouteClosing> Close(JsonElement? input)
    {
        if (Input.Integer(input.Get("routeId")) is not (> 0 and var routeIdInput))
        {
            throw ActionException.Invalid("Ruta no válida.");
        }
        if (Amount(input.Get("collectedTotal")) is not { } collectedInput
            || Amount(input.Get("cashAmount")) is not { } cashInput
            || Amount(input.Get("yapeAmount")) is not { } yapeInput)
        {
            throw ActionException.Invalid("Los montos deben ser números válidos de 0 o más.");
        }
        var (collected, cash, yape) = (RoundMoney(collectedInput), RoundMoney(cashInput), RoundMoney(yapeInput));
        if (Math.Round((cash + yape) * 100, MidpointRounding.AwayFromZero) != Math.Round(collected * 100, MidpointRounding.AwayFromZero))
        {
            throw ActionException.Invalid("Efectivo + Yape debe ser igual al Total Real Cobrado.");
        }
        var paymentMethod = (cash > 0, yape > 0) switch
        {
            (true, true) => "Mixto",
            (_, true) => "Yape/Plin",
            _ => "Efectivo",
        };
        if (Input.Array(input.Get("returns")) is not { } returns)
        {
            throw ActionException.Invalid("Datos de retorno no válidos.");
        }

        var returned = new List<(double ItemId, double Back)>();
        foreach (var entry in returns)
        {
            // The reference reads `r.itemId` without a guard, so a `null` entry is a server error.
            if (entry.IsNull())
            {
                throw ActionException.Internal();
            }
            if (Input.Integer(entry.Get("itemId")) is not { } itemId || Input.Integer(entry.Get("returned")) is not (>= 0 and var back))
            {
                throw ActionException.Invalid("Las cantidades de retorno deben ser enteros de 0 o más.");
            }
            var index = returned.FindIndex(r => r.ItemId == itemId);
            if (index >= 0)
            {
                returned[index] = (itemId, back);
            }
            else
            {
                returned.Add((itemId, back));
            }
        }

        return await InTransaction(db, logger, "No se pudo cerrar la ruta. Inténtalo nuevamente.", async (connection, transaction) =>
        {
            int routeId;
            string routeName;
            await using (var command = Command(connection, transaction,
                "select id, name from routes where id = @id and status = 'active' for update", ("id", ToInt32((long)routeIdInput))))
            await using (var reader = await command.ExecuteReaderAsync())
            {
                if (!await reader.ReadAsync())
                {
                    throw new RejectedException("Esta ruta ya fue cerrada o no existe.");
                }
                (routeId, routeName) = (reader.GetInt32(0), reader.GetString(1));
            }

            var items = new List<(int Id, int VariantId, string ProductName, string VariantLabel, decimal UnitPrice, int QuantityOut)>();
            await using (var command = Command(connection, transaction,
                """
                select id, variant_id, product_name, variant_label, unit_price, quantity_out
                from route_items where route_id = @route order by id
                """,
                ("route", routeId)))
            await using (var reader = await command.ExecuteReaderAsync())
            {
                while (await reader.ReadAsync())
                {
                    items.Add((reader.GetInt32(0), reader.GetInt32(1), reader.GetString(2), reader.GetString(3), reader.GetDecimal(4), reader.GetInt32(5)));
                }
            }

            long unitsSold = 0, unitsReturned = 0;
            var soldItems = new List<NewSaleItem>();
            foreach (var item in items)
            {
                var back = returned.FindIndex(r => r.ItemId == item.Id) is >= 0 and var at ? returned[at].Back : 0;
                if (back > item.QuantityOut)
                {
                    throw new RejectedException($"{item.ProductName} ({item.VariantLabel}): no pueden regresar más de {item.QuantityOut} u.");
                }
                var backUnits = (int)back;
                var sold = (long)(item.QuantityOut - backUnits);
                unitsSold += sold;
                unitsReturned += backUnits;

                await using (var command = Command(connection, transaction,
                    "update route_items set quantity_returned = @back where id = @id", ("back", backUnits), ("id", item.Id)))
                {
                    await command.ExecuteNonQueryAsync();
                }
                if (backUnits > 0)
                {
                    await using var command = Command(connection, transaction,
                        "update variants set stock = stock + @back where id = @id", ("back", backUnits), ("id", item.VariantId));
                    await command.ExecuteNonQueryAsync();
                }
                if (sold > 0)
                {
                    var unitPrice = Api.Money(item.UnitPrice);
                    soldItems.Add(new NewSaleItem(
                        item.VariantId, item.ProductName, item.VariantLabel, "Unidad", sold, sold, unitPrice, RoundMoney(unitPrice * sold)));
                }
            }

            var systemTotal = RoundMoney(soldItems.Sum(item => item.Subtotal));
            if (soldItems.Count == 0 && collected > 0)
            {
                throw new RejectedException("No hay unidades vendidas: el total cobrado debe ser S/ 0.00.");
            }

            int? saleId = soldItems.Count == 0
                ? null
                : (await Sales.InsertSale(connection, transaction, routeName, null, paymentMethod, collected, soldItems)).Id;

            await using (var command = Command(connection, transaction,
                """
                update routes set status = 'closed', payment_method = @method, sale_id = @sale, total = @total,
                    system_total = @systemTotal, cash_amount = @cash, yape_amount = @yape, closed_at = @closedAt
                where id = @id
                """,
                ("method", paymentMethod), ("sale", saleId), ("total", FixedMoney(collected)), ("systemTotal", FixedMoney(systemTotal)),
                ("cash", FixedMoney(cash)), ("yape", FixedMoney(yape)), ("closedAt", clock.GetUtcNow()), ("id", routeId)))
            {
                await command.ExecuteNonQueryAsync();
            }

            return new RouteClosing(routeId, saleId, collected, systemTotal, cash, yape, unitsSold, unitsReturned, paymentMethod);
        });
    }

    /// <summary><c>isMoney</c>: a finite JSON number from 0 to 1,000,000.</summary>
    private static double? Amount(JsonElement? value) => Input.Number(value) is (>= 0 and <= MaxAmount) and var amount ? amount : null;

    /// <summary><c>Ruta ${toLocaleDateString('es-PE', { timeZone: 'America/Lima' })}</c>, for example <c>Ruta 5/1/2026</c>.</summary>
    private string DefaultName()
    {
        var today = DateRanges.NowInLima(clock);
        return $"Ruta {today.Day}/{today.Month}/{today.Year}";
    }
}

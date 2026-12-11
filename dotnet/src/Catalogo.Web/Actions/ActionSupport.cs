using Npgsql;

namespace Catalogo.Web.Actions;

/// <summary>Why an action did not complete, answered like the reference's <c>{ ok: false, error }</c> results.</summary>
public sealed class ActionException(int status, string message) : Exception(message)
{
    public int Status { get; } = status;

    public static ActionException Invalid(string message) => new(StatusCodes.Status400BadRequest, message);

    /// <summary>Where the reference would throw a <c>TypeError</c> outside its try block.</summary>
    public static ActionException Internal() => new(StatusCodes.Status500InternalServerError, "Error interno del servidor.");
}

/// <summary>A business rule failure raised inside a transaction so the transaction rolls back.</summary>
public sealed class RejectedException(string message) : Exception(message);

public static class ActionSupport
{
    public static readonly string[] SaleUnits = ["Unidad", "Paquete", "Caja"];

    /// <summary>
    /// Runs <paramref name="work"/> in one transaction. A rejection keeps its message; any other failure is logged and
    /// hidden behind <paramref name="fallback"/>, like the reference's catch blocks.
    /// </summary>
    public static async Task<T> InTransaction<T>(
        NpgsqlDataSource db,
        ILogger logger,
        string fallback,
        Func<NpgsqlConnection, NpgsqlTransaction, Task<T>> work)
    {
        try
        {
            await using var connection = await db.OpenConnectionAsync();
            await using var transaction = await connection.BeginTransactionAsync();
            var result = await work(connection, transaction);
            await transaction.CommitAsync();
            return result;
        }
        catch (RejectedException rejected)
        {
            throw ActionException.Invalid(rejected.Message);
        }
        catch (Exception exception) when (exception is not ActionException)
        {
            logger.LogError(exception, "{Fallback}", fallback);
            throw ActionException.Invalid(fallback);
        }
    }

    public static NpgsqlCommand Command(NpgsqlConnection connection, NpgsqlTransaction transaction, string sql, params (string Name, object? Value)[] parameters)
    {
        var command = new NpgsqlCommand(sql, connection, transaction);
        foreach (var (name, value) in parameters)
        {
            command.Parameters.AddWithValue(name, value ?? DBNull.Value);
        }
        return command;
    }

    /// <summary>How many base units one <paramref name="unit"/> holds, like the reference's <c>unitFactor</c>.</summary>
    public static int UnitFactor(int packSize, int boxSize, string unit) => unit switch
    {
        "Paquete" => packSize,
        "Caja" => boxSize,
        _ => 1,
    };

    /// <summary>An id or quantity the reference accepted but PostgreSQL's <c>integer</c> columns would refuse fails the transaction.</summary>
    public static int ToInt32(long value) =>
        value is >= int.MinValue and <= int.MaxValue
            ? (int)value
            : throw new OverflowException($"{value} is out of range for an integer column");

    public static double RoundMoney(double value) => Math.Round(value * 100, MidpointRounding.AwayFromZero) / 100;

    /// <summary>
    /// <c>value.toFixed(2)</c> stored as a <c>numeric</c>: always two decimals (<c>3.00</c>, not <c>3</c>), like the Rust
    /// <c>format!("{value:.2}")</c>.
    /// </summary>
    public static decimal FixedMoney(double value) =>
        decimal.Parse(value.ToString("F2", System.Globalization.CultureInfo.InvariantCulture), System.Globalization.CultureInfo.InvariantCulture);
}

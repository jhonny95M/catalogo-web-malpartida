using System.Globalization;
using System.Text;
using System.Text.Json;

namespace Catalogo.Web.Support;

/// <summary>Input checks with the same semantics as the JavaScript reference actions.</summary>
public static class Input
{
    /// <summary>JavaScript's <c>Number.MAX_SAFE_INTEGER</c>.</summary>
    public const double MaxSafeInteger = 9_007_199_254_740_991.0;

    /// <summary>The property of a JSON object; null when the value is not an object or lacks it (a JSON null is returned as a value).</summary>
    public static JsonElement? Get(this JsonElement? value, string name) =>
        value is { ValueKind: JsonValueKind.Object } obj && obj.TryGetProperty(name, out var property) ? property : null;

    public static bool IsNull(this JsonElement? value) => value is null || value.Value.ValueKind == JsonValueKind.Null;

    /// <summary><c>typeof value === 'string' ? value.trim().slice(0, max) : ''</c>, counting Unicode scalar values.</summary>
    public static string Text(JsonElement? value, int max = int.MaxValue)
    {
        if (value is not { ValueKind: JsonValueKind.String } text)
        {
            return string.Empty;
        }

        var trimmed = text.GetString()!.Trim();
        if (trimmed.Length <= max)
        {
            return trimmed;
        }

        var builder = new StringBuilder();
        var count = 0;
        foreach (var rune in trimmed.EnumerateRunes())
        {
            if (count++ == max)
            {
                break;
            }
            builder.Append(rune.ToString());
        }
        return builder.ToString();
    }

    /// <summary>The value when it is a finite JSON number.</summary>
    public static double? Number(JsonElement? value) =>
        value is { ValueKind: JsonValueKind.Number } number && number.TryGetDouble(out var result) && double.IsFinite(result)
            ? result
            : null;

    /// <summary>The value when it is a JSON number that <c>Number.isInteger</c> accepts.</summary>
    public static double? Integer(JsonElement? value) => Number(value) is { } number && Math.Floor(number) == number ? number : null;

    /// <summary>An integer within <c>min..=max</c>, like the reference's <c>isInt</c> helper.</summary>
    public static long? IntIn(JsonElement? value, double min, double max) =>
        Integer(value) is { } number && number >= min && number <= max ? (long)number : null;

    /// <summary>The string value when it is one of <paramref name="allowed"/>.</summary>
    public static string? OneOf(JsonElement? value, IReadOnlyList<string> allowed) =>
        value is { ValueKind: JsonValueKind.String } text && allowed.Contains(text.GetString()) ? text.GetString() : null;

    /// <summary>The items of a JSON array.</summary>
    public static List<JsonElement?>? Array(JsonElement? value) =>
        value is { ValueKind: JsonValueKind.Array } array
            ? array.EnumerateArray().Select(item => (JsonElement?)item).ToList()
            : null;

    /// <summary>JavaScript's <c>Number(text)</c> for a route parameter, <c>NaN</c> when it isn't numeric.</summary>
    public static double JsNumber(string text)
    {
        text = text.Trim();
        if (text.Length == 0)
        {
            return 0;
        }

        var prefix = text.Length >= 2 ? text[..2].ToLowerInvariant() : string.Empty;
        var radix = prefix switch
        {
            "0x" => 16,
            "0o" => 8,
            "0b" => 2,
            _ => 0,
        };
        if (radix != 0)
        {
            try
            {
                return Convert.ToUInt64(text[2..], radix);
            }
            catch (Exception exception) when (exception is FormatException or OverflowException or ArgumentException)
            {
                return double.NaN;
            }
        }

        if (!text.All(c => char.IsAsciiDigit(c) || c is '.' or 'e' or 'E' or '+' or '-'))
        {
            return double.NaN;
        }

        return double.TryParse(text, NumberStyles.Float, CultureInfo.InvariantCulture, out var number) ? number : double.NaN;
    }
}

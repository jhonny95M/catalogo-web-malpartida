using System.Text.Json;
using Microsoft.Net.Http.Headers;

namespace Catalogo.Web.Support;

/// <summary>The JSON conventions the shop API shares with the Node, Next.js and Rust servers.</summary>
public static class Api
{
    /// <summary>Like <c>express.json()</c>'s default limit.</summary>
    public const int MaxBodyBytes = 100 * 1024;

    public static IResult Error(int status, string message) =>
        Results.Json(new ErrorBody(false, message), statusCode: status);

    public static IResult NotFound() => Error(StatusCodes.Status404NotFound, "Recurso no encontrado.");

    public static IResult InternalError() => Error(StatusCodes.Status500InternalServerError, "Error interno del servidor.");

    /// <summary>Numeric columns travel as JSON numbers, like the Node servers send them.</summary>
    public static double Money(decimal value) => (double)value;

    /// <summary>Same shape as JavaScript's <c>Date#toISOString()</c>, for example <c>2026-12-02T15:04:05.123Z</c>.</summary>
    public static string IsoTimestamp(DateTime value) =>
        value.ToUniversalTime().ToString("yyyy'-'MM'-'dd'T'HH':'mm':'ss'.'fff'Z'", System.Globalization.CultureInfo.InvariantCulture);

    /// <summary>
    /// The request body as the Express reference sees it: null unless it is a JSON object or array.
    /// Malformed JSON, or JSON that is neither an object nor an array, is answered like <c>express.json()</c> in strict mode.
    /// </summary>
    public static async Task<(JsonElement? Body, IResult? Rejection)> ReadBody(HttpRequest request)
    {
        if (request.ContentLength > MaxBodyBytes)
        {
            return (null, Error(StatusCodes.Status413PayloadTooLarge, "Solicitud demasiado grande."));
        }

        using var buffer = new MemoryStream();
        var chunk = new byte[8192];
        int read;
        while ((read = await request.Body.ReadAsync(chunk, request.HttpContext.RequestAborted)) > 0)
        {
            if (buffer.Length + read > MaxBodyBytes)
            {
                return (null, Error(StatusCodes.Status413PayloadTooLarge, "Solicitud demasiado grande."));
            }
            buffer.Write(chunk, 0, read);
        }

        if (!IsJson(request))
        {
            return (null, null);
        }

        var bytes = buffer.ToArray();
        var first = bytes.FirstOrDefault(b => b is not ((byte)' ' or (byte)'\t' or (byte)'\n' or (byte)'\r' or 0x0C));
        if (first == 0)
        {
            return (null, null);
        }
        if (first is not ((byte)'{' or (byte)'['))
        {
            return (null, Error(StatusCodes.Status400BadRequest, "Solicitud no válida."));
        }

        try
        {
            using var document = JsonDocument.Parse(bytes);
            return (document.RootElement.Clone(), null);
        }
        catch (JsonException)
        {
            return (null, Error(StatusCodes.Status400BadRequest, "Solicitud no válida."));
        }
    }

    private static bool IsJson(HttpRequest request)
    {
        if (!MediaTypeHeaderValue.TryParse(request.ContentType, out var mediaType) || mediaType.MediaType.Value is not { } type)
        {
            return false;
        }

        return type.Equals("application/json", StringComparison.OrdinalIgnoreCase)
            || type.EndsWith("+json", StringComparison.OrdinalIgnoreCase);
    }

    private sealed record ErrorBody(bool Ok, string Error);
}

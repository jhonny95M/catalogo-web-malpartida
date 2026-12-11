using System.Globalization;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace Catalogo.Web.Tests.Support;

/// <summary>JSON comparisons where numbers compare by value (<c>3</c> equals <c>3.0</c>), like JSON clients read them.</summary>
public static class JsonAssert
{
    public static JsonNode? ToNode(object? value) => value switch
    {
        null => null,
        JsonNode node => node.DeepClone(),
        JsonElement element => JsonNode.Parse(element.GetRawText()),
        _ => JsonSerializer.SerializeToNode(value),
    };

    /// <summary>Like <c>assert_exact_json</c>: the same document.</summary>
    public static void Exact(object? expected, JsonNode? actual) => Compare(ToNode(expected), actual, "$", subset: false, actual);

    /// <summary>Like <c>assert_json</c>: every member of <paramref name="expected"/> appears in <paramref name="actual"/>.</summary>
    public static void Contains(object? expected, JsonNode? actual) => Compare(ToNode(expected), actual, "$", subset: true, actual);

    private static void Compare(JsonNode? expected, JsonNode? actual, string path, bool subset, JsonNode? root)
    {
        string Describe() =>
            $"JSON differs at {path}.\nExpected: {expected?.ToJsonString() ?? "null"}\nActual:   {actual?.ToJsonString() ?? "null"}\nDocument: {root?.ToJsonString() ?? "null"}";

        if (expected is null || actual is null)
        {
            Assert.True(expected is null && actual is null, Describe());
            return;
        }

        var kind = expected.GetValueKind();
        Assert.True(kind == actual.GetValueKind(), Describe());
        switch (expected)
        {
            case JsonObject expectedObject:
                var actualObject = actual.AsObject();
                if (!subset)
                {
                    Assert.True(
                        expectedObject.Select(p => p.Key).Order().SequenceEqual(actualObject.Select(p => p.Key).Order()),
                        Describe());
                }
                foreach (var (key, value) in expectedObject)
                {
                    Assert.True(actualObject.ContainsKey(key), Describe());
                    Compare(value, actualObject[key], $"{path}.{key}", subset, root);
                }
                break;
            case JsonArray expectedArray:
                var actualArray = actual.AsArray();
                Assert.True(expectedArray.Count == actualArray.Count, Describe());
                for (var i = 0; i < expectedArray.Count; i++)
                {
                    Compare(expectedArray[i], actualArray[i], $"{path}[{i}]", subset, root);
                }
                break;
            default:
                Assert.True(kind switch
                {
                    JsonValueKind.Number => Number(expected) == Number(actual),
                    JsonValueKind.String => expected.GetValue<string>() == actual.GetValue<string>(),
                    _ => true,
                }, Describe());
                break;
        }
    }

    private static double Number(JsonNode node) => double.Parse(node.ToJsonString(), CultureInfo.InvariantCulture);
}

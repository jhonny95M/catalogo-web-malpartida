using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

namespace Catalogo.Web.Tests.Support;

/// <summary>
/// Base for the HTTP feature tests ported from <c>rust/tests</c>: every test starts on empty tables with the real clock.
/// </summary>
public abstract class AppTest(AppFactory app) : IAsyncLifetime
{
    private HttpClient? client;

    protected HttpClient Client => client ?? throw new InvalidOperationException("The test was not initialized.");

    public async ValueTask InitializeAsync()
    {
        await TestDatabase.EnsureCreated();
        await TestDatabase.Truncate();
        app.Clock.Now = null;
        client = app.CreateClient(new() { AllowAutoRedirect = false });
    }

    public ValueTask DisposeAsync()
    {
        client?.Dispose();
        GC.SuppressFinalize(this);
        return ValueTask.CompletedTask;
    }

    /// <summary>Freezes the app clock, like <c>app.travel_to</c>.</summary>
    protected void TravelTo(string time) => app.Clock.Now = new DateTimeOffset(Db.At(time));

    protected Task<TestResponse> Get(string uri) => Send(HttpMethod.Get, uri, null);

    protected Task<TestResponse> Delete(string uri) => Send(HttpMethod.Delete, uri, null);

    protected Task<TestResponse> Patch(string uri) => Send(HttpMethod.Patch, uri, null);

    protected Task<TestResponse> Post(string uri, object? json) => Send(HttpMethod.Post, uri, Json(json));

    protected Task<TestResponse> Put(string uri, object? json) => Send(HttpMethod.Put, uri, Json(json));

    /// <summary>Sends <paramref name="body"/> verbatim as <c>application/json</c>.</summary>
    protected Task<TestResponse> SendRaw(HttpMethod method, string uri, string body)
    {
        var content = new StringContent(body, Encoding.UTF8);
        content.Headers.ContentType = new MediaTypeHeaderValue("application/json");
        return Send(method, uri, content);
    }

    private static StringContent Json(object? value)
    {
        var content = new StringContent(JsonAssert.ToNode(value)?.ToJsonString() ?? "null", Encoding.UTF8);
        content.Headers.ContentType = new MediaTypeHeaderValue("application/json");
        return content;
    }

    private async Task<TestResponse> Send(HttpMethod method, string uri, HttpContent? content)
    {
        using var request = new HttpRequestMessage(method, uri) { Content = content };
        using var response = await Client.SendAsync(request);
        return new TestResponse((int)response.StatusCode, await response.Content.ReadAsStringAsync());
    }
}

public sealed partial class TestResponse(int status, string body)
{
    public int Status { get; } = status;

    public string Body { get; } = body;

    public JsonNode? Json() => JsonNode.Parse(Body);

    public TestResponse AssertStatus(int expected)
    {
        Assert.True(expected == Status, $"Expected status {expected} but got {Status}: {Body}");
        return this;
    }

    public TestResponse AssertOk() => AssertStatus((int)HttpStatusCode.OK);

    public TestResponse AssertBadRequest() => AssertStatus((int)HttpStatusCode.BadRequest);

    public TestResponse AssertNotFound() => AssertStatus((int)HttpStatusCode.NotFound);

    public TestResponse AssertExactJson(object? expected)
    {
        JsonAssert.Exact(expected, Json());
        return this;
    }

    public TestResponse AssertJson(object? expected)
    {
        JsonAssert.Contains(expected, Json());
        return this;
    }

    /// <summary>The Inertia page object embedded in the HTML response.</summary>
    public InertiaPage AssertInertia()
    {
        var match = PageScript().Match(Body);
        Assert.True(match.Success, $"The response is not an Inertia page: {Body}");
        return new InertiaPage(JsonNode.Parse(WebUtility.HtmlDecode(match.Groups[1].Value))!);
    }

    /// <summary>The document title, like <c>assert_head().title</c>.</summary>
    public string Title()
    {
        var match = TitleTag().Match(Body);
        Assert.True(match.Success, $"The response has no <title>: {Body}");
        return WebUtility.HtmlDecode(match.Groups[1].Value);
    }

    [GeneratedRegex("""<script[^>]*data-page="app"[^>]*>(.*?)</script>""", RegexOptions.Singleline)]
    private static partial Regex PageScript();

    [GeneratedRegex("<title[^>]*>(.*?)</title>", RegexOptions.Singleline)]
    private static partial Regex TitleTag();
}

public sealed class InertiaPage(JsonNode page)
{
    public JsonNode? Props => page["props"];

    public InertiaPage Component(string expected)
    {
        Assert.Equal(expected, page["component"]?.GetValue<string>());
        return this;
    }

    public InertiaPage EqualsAt(string path, object? expected)
    {
        Assert.True(TryResolve(path, out var actual), $"Prop {path} is missing.");
        JsonAssert.Exact(expected, actual);
        return this;
    }

    public InertiaPage HasCount(string path, int count)
    {
        Assert.True(TryResolve(path, out var actual) && actual is JsonArray, $"Prop {path} is not an array.");
        Assert.Equal(count, actual!.AsArray().Count);
        return this;
    }

    public InertiaPage Missing(string path)
    {
        Assert.False(TryResolve(path, out _), $"Prop {path} should be missing.");
        return this;
    }

    private bool TryResolve(string path, out JsonNode? node)
    {
        node = Props;
        foreach (var segment in path.Split('.'))
        {
            switch (node)
            {
                case JsonObject obj when obj.TryGetPropertyValue(segment, out var child):
                    node = child;
                    break;
                case JsonArray array when int.TryParse(segment, out var index) && index >= 0 && index < array.Count:
                    node = array[index];
                    break;
                default:
                    node = null;
                    return false;
            }
        }
        return true;
    }
}

public static class JsonExtensions
{
    public static int Int(this JsonNode? node) => node!.GetValue<JsonElement>().GetInt32();
}

# dotnet/ — ASP.NET Core 11 + Inertia.Net + Svelte 5

The shop on ASP.NET Core 11 Minimal APIs with the [Inertia.Net](https://github.com/adzamkomladev/Inertia.Net) v3 adapter and
Npgsql, on the shared PostgreSQL database. The Svelte frontend is a copy of `rust/resources/js`; the backend is a port of
`rust/src`, with the same pages, JSON API and error messages.

## Requirements

- .NET SDK 11 (pinned in `global.json`), Node.js 22+.
- The shared database from the root `docker-compose.yml`.

## Run

```sh
cd src/Catalogo.Web
npm install
npm run dev        # Vite dev server (writes wwwroot/hot)
# in another terminal
DATABASE_URL=postgres://catalogo:catalogo@127.0.0.1:5432/catalogo dotnet run --urls http://localhost:5080
```

Settings come from environment variables (or `ConnectionStrings:Catalogo`):

| Variable | Meaning |
| --- | --- |
| `DATABASE_URL` | `postgres://user:pass@host:port/db` of the shared database |
| `INERTIA_SSR` | `true` to render first visits on the SSR server (port 13714) |
| `INERTIA_SSR_MAX_ACTIVE` | Renders in flight per SSR server before pages fall back to client rendering (Inertia.Net default 8; `0` = no limit) |

### Production with server-side rendering

```sh
cd src/Catalogo.Web
npm run build:ssr                       # client assets + bootstrap/ssr/app.js
dotnet publish -c Release -o ../../publish
node bootstrap/ssr/app.js               # SSR server on port 13714
INERTIA_SSR=true DATABASE_URL=... dotnet ../../publish/Catalogo.Web.dll --contentRoot .
```

With the default limit, pages beyond 8 concurrent renders plus 32 queued are rendered on the client under load.

## Tests

```sh
dotnet test Catalogo.slnx                  # 57 integration tests ported from rust/tests
cd src/Catalogo.Web && npx vp test         # frontend unit tests
```

Integration tests use the database `catalogo_dotnet_test` (or `TEST_DATABASE_URL`), created from `db/init/01-schema.sql`
and emptied before each test. They never touch `catalogo`.

## Layout

| Path | Contents |
| --- | --- |
| `src/Catalogo.Web/Program.cs` | Services, Inertia, error handling, routes |
| `src/Catalogo.Web/Endpoints/` | JSON API and Inertia pages |
| `src/Catalogo.Web/Actions/` | Catalog, sales, inventory, street routes, dashboard |
| `src/Catalogo.Web/Support/` | JSON input rules, API errors, date ranges, database |
| `src/Catalogo.Web/resources/js/` | Svelte frontend (copied from `rust/`) |
| `tests/Catalogo.Web.Tests/` | xUnit v3 integration tests |

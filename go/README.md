# go/ — Go net/http + gonertia + Svelte 5

The shop on Go's standard `net/http` router with the [gonertia](https://github.com/romsar/gonertia) v3 Inertia
adapter and [pgx](https://github.com/jackc/pgx), on the shared PostgreSQL database. The Svelte frontend is a copy of
`rust/resources/js`; the backend is a port of `dotnet/` (itself a port of `rust/src`), with the same pages, JSON API and
error messages.

## Requirements

- Go 1.23+ (gonertia's minimum; developed on Go 1.27.5), Node.js 22+.
- The shared database from the root `docker-compose.yml`.

## Run

```sh
npm install
npm run dev        # Vite dev server (writes public/hot)
# in another terminal
DATABASE_URL=postgres://catalogo:catalogo@127.0.0.1:5432/catalogo go run .
```

The app listens on http://127.0.0.1:8090. The Vite tags are resolved once at startup, so start `npm run dev` before
the app (or restart the app after starting or stopping Vite).

Settings come from environment variables:

| Variable | Meaning |
| --- | --- |
| `DATABASE_URL` | `postgres://user:pass@host:port/db` of the shared database; pgx options such as `pool_max_conns` are accepted (default pool: 50 connections) |
| `HOST`, `PORT` | Listening address (default `127.0.0.1:8090`) |
| `INERTIA_SSR` | `true` to render first visits on the SSR server |
| `INERTIA_SSR_URL` | SSR server URL (default `http://127.0.0.1:13714`) |

### Production with server-side rendering

```sh
npm run build:ssr                 # client assets + bootstrap/ssr/app.js
go build -o catalogo .
node bootstrap/ssr/app.js         # SSR server on port 13714
INERTIA_SSR=true DATABASE_URL=... ./catalogo
```

gonertia has no concurrency limit: every page waits for its server render, and falls back to client rendering only
when the SSR server fails or is down.

## Tests

```sh
go test .          # 57 integration tests ported from rust/tests
npx vp test        # frontend unit tests
```

Use `go test .`, not `go test ./...`: `./...` also walks `node_modules`, which ships a stray Go package.

Integration tests use the database `catalogo_go_test` (or `TEST_DATABASE_URL`), created from `db/init/01-schema.sql`
and emptied before each test. They never touch `catalogo`, and they do not need a frontend build.

## Layout

| Path | Contents |
| --- | --- |
| `main.go` | Configuration, database pool, gonertia setup, Vite tags |
| `server.go` | Routes, Inertia pages, static files, error handling |
| `api.go`, `input.go` | JSON body rules and API errors, input checks with the reference's JavaScript semantics |
| `catalog.go`, `sales.go`, `inventory.go`, `streetroutes.go`, `dashboard.go` | The shop's actions and reads |
| `dateranges.go`, `store.go` | Dashboard date ranges, transactions and money helpers |
| `*_test.go` | Integration tests and their helpers |
| `templates/app.html` | Root template |
| `resources/js/` | Svelte frontend (copied from `rust/`) |

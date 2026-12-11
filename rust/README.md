# Inversiones Malpartida — Laravel for Rust + Svelte

Third implementation of the shop (catalog, quote cart, POS, street route, inventory and sales
dashboard), built with [Laravel for Rust](https://laravel.com/rust/docs) 0.3, Inertia v3 and
Svelte 5. It uses the shared PostgreSQL database and serves the same JSON API and screens as
`angular/` and `react/`.

## Requirements

- Rust 1.100 or newer and Node.js with npm.
- The shared Postgres running: `docker compose up -d db` from the repository root.

## Run

From this folder:

```sh
npm install
npm run dev
```

`npm run dev` starts the Rust server (http://localhost:8000), the queue worker and Vite. Settings
come from environment variables or the git-ignored `rust/.env`:

| Variable | Value |
| --- | --- |
| `DB_CONNECTION` | `postgres` |
| `DATABASE_URL` | `postgres://catalogo:catalogo@localhost:5432/catalogo` |
| `APP_ENV` / `APP_URL` | `local` / `http://localhost:8000` (requests from other hosts are rejected with 400) |
| `SESSION_DRIVER` | `cookie` (the shared schema has no `sessions` table; the database driver fails with 500) |
| `CACHE_STORE` / `QUEUE_CONNECTION` | `memory` / `sync` (no `cache` or `jobs` tables either) |

### Production with server-side rendering

```sh
npm run build:ssr                 # client assets + SSR bundle (bootstrap/ssr/app.js)
cargo build --release
node bootstrap/ssr/app.js         # SSR server on port 13714
INERTIA_SSR=true APP_ENV=production ./target/release/rust serve
```

Start the SSR server before the binary: outside debug mode Laravel checks for the bundle only at
startup. If the SSR server is down, pages fall back to client-side rendering. Delete
`public/hot` if a dev server was force-stopped, or the pages keep pointing at Vite.

Do not run `laravel migrate` or `migrate:fresh` against `catalogo`: the schema in
`db/init/01-schema.sql` is shared by every implementation, and `migrate:fresh` drops all tables.

## Test

```sh
cargo test               # HTTP tests; needs Postgres, uses catalogo_test_N copies
npm test                 # Domain and store unit tests (vp test)
npm run types:check      # svelte-check
npm run check            # format, lint and types
cargo clippy --all-targets
```

Tests build their databases from `db/init/01-schema.sql` through
`database/migrations/0001_01_01_000000_create_shop_schema.rs`. Override the server with
`TEST_DATABASE_URL` (default `postgres://catalogo:catalogo@127.0.0.1:5432/catalogo_test`).

## Layout

| Path | Contents |
| --- | --- |
| `src/routes/{web,api}.rs` | Page routes and the JSON API (`/api/...`) |
| `src/http/handlers/` | Request handlers, one module per resource or page |
| `src/actions/` | Domain operations: sales, inventory, routes, dashboard, catalog and active route queries |
| `src/models/` | Models over the shared tables |
| `src/support/` | JSON helpers (`{ok:false,error}`, money, ISO dates), input parsing, date ranges |
| `resources/js/pages/` | Inertia pages (`Catalog`, `Quote`, `Pos`, `Inventory`, `StreetRoute`, `Dashboard`) |
| `resources/js/lib/` | Domain logic ported from `angular/src/domain`, cart store, API client, icons |
| `resources/js/components/` | Shared and per-page Svelte components |

## Differences from the other implementations

- Whole numbers in JSON are written as `30.0` instead of `30` (same value once parsed).
- The request body limit is 2 MB instead of 100 kB.
- Sales and route dispatch lock only the `variants` rows.
- Page data (products, active route, dashboard) arrives as Inertia props instead of client fetches.

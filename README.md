# Inversiones Malpartida — Catalog, POS and sales control

Web app for a haberdashery, stationery and liquor shop in San Martín de Pangoa (Peruvian jungle): a public catalog
with WhatsApp ordering, a quote builder, a point of sale, inventory, street-route sales control and a sales dashboard.

One product, one implementation per technology, one shared PostgreSQL database. Every implementation has the same
screens, the same JSON API and the same Spanish error messages, so they can be compared side by side.

```text
.
├── react/               # Next.js 16 + React 19 (original implementation)
├── angular/             # Angular 22 SSR + Express REST API
├── rust/                # Laravel for Rust + Inertia + Svelte 5
├── dotnet/              # ASP.NET Core 11 + Inertia.Net + Svelte 5
├── go/                  # Go net/http + gonertia + Svelte 5
├── db/init/             # Shared schema and seed
├── db/pgadmin/          # pgAdmin server definition
├── scripts/             # Database backup / restore
├── docs/                # Documentation (start with docs/architecture.md)
├── odd/                 # Feature documents and work logs
└── docker-compose.yml   # Shared PostgreSQL service (+ pgAdmin)
```

## Features

| Screen | Path | What it does |
| --- | --- | --- |
| Catalog | `/` | Products by category with variants, stock badges, filters and a WhatsApp order bar |
| Quote | `/carrito` | Cart and quote builder with PDF export |
| POS | `/pos` | Counter sales by unit, pack or box, with DNI/RUC and a printable ticket |
| Inventory | `/inventario` | Products, variants, prices and stock entries |
| Street route | `/ruta` | Dispatch merchandise to a route and close it with returns and a cash/Yape split |
| Dashboard | `/dashboard` | KPIs, sales series, top products and low stock for a week, month or custom range (America/Lima) |

## Implementations

| Implementation | Stack | Dev command (from its folder) | URL |
| --- | --- | --- | --- |
| `react/` | Next.js 16, React 19, server actions | `pnpm install && pnpm dev` | http://localhost:3000 |
| `angular/` | Angular 22 SSR, Express REST API | `pnpm install && pnpm start` | http://localhost:4200 |
| `rust/` | Laravel for Rust 0.3, Inertia v3, Svelte 5 | `npm install && npm run dev` (see [rust/README.md](rust/README.md)) | http://localhost:8000 |
| `go/` | Go 1.27 net/http, gonertia v3, pgx, Svelte 5 | see [go/README.md](go/README.md) | http://localhost:8090 |
| `dotnet/` | ASP.NET Core 11 Minimal APIs, Inertia.Net, Npgsql, Svelte 5 | see [dotnet/README.md](dotnet/README.md) | http://localhost:5080 |

`rust/`, `dotnet/` and `go/` share the same Svelte frontend (copied, not linked) and differ only in the backend.

## Quick start

1. Start Postgres from the repository root: `docker compose up -d db`.
   pgAdmin is optional: `docker compose up -d pgadmin`, then open http://localhost:5050.
2. Set `DATABASE_URL=postgres://catalogo:catalogo@localhost:5432/catalogo`, as an environment
   variable or in the implementation's git-ignored env file (`react/.env.local`, `angular/.env`, `rust/.env`). The Rust app also needs
   `DB_CONNECTION=postgres`.
3. Run the dev command of the implementation you want from its folder.

No implementation migrates the shared database; the schema lives in `db/init/01-schema.sql`.

## Tests

| Implementation | Command | Notes |
| --- | --- | --- |
| `rust/` | `cargo test` and `npx vp test` | Integration tests on numbered `catalogo_test` databases |
| `dotnet/` | `dotnet test Catalogo.slnx` and `npx vp test` (in `src/Catalogo.Web`) | 57 integration tests ported from `rust/`, on `catalogo_dotnet_test` |
| `go/` | `go test .` and `npx vp test` | 57 integration tests ported from `rust/`, on `catalogo_go_test` |

## Performance

Production builds on the same Windows machine (20 cores, local Docker Postgres), one app at a time: 50 concurrent
connections, 2 s warm-up and 10 s per route, GET only, 0 errors. Pages are server-rendered in every implementation.

| Route (requests/s) | React | Angular | Rust + SSR | .NET + SSR | Go + SSR |
| --- | --- | --- | --- | --- | --- |
| `/` | 268 | 66 | 1,032 | 1,234 | 1,074 |
| `/pos` | 303 | 116 | 1,164 | 1,199 | 1,201 |
| `/dashboard` | 192 | 112 | 1,064 | 968 | 1,074 |
| `/api/products` | — | 3,132 | 6,770 | 8,971 | 10,690 |
| `/api/dashboard` | — | 978 | 2,735 | 3,901 | 6,359 |

- React has no JSON API: it uses server actions.
- Go was measured on 2026-12-16; Rust and .NET, measured again the same day, stayed within 6% of the figures above.
- In `rust/`, `dotnet/` and `go/` the HTML is rendered by the same Node SSR server, so page throughput is bound by it; the API
  rows compare the backends alone.
- `dotnet/` needs `INERTIA_SSR_MAX_ACTIVE=0` for this comparison: with Inertia.Net's default limit, pages beyond 8
  concurrent renders fall back to client rendering under load.
- Memory after the run: React 345 MB, Angular 477 MB, Rust 47 MB + 93 MB (Node SSR), .NET 139 MB + 249 MB (Node SSR), Go 40 MB + 87 MB (Node SSR).

## Adding an implementation

To add an implementation in another language, follow
[docs/architecture.md](docs/architecture.md#adding-another-implementation).

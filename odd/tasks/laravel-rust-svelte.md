# Laravel for Rust + Inertia + Svelte implementation

Objective: add a third implementation of the shop app in `rust/` (Laravel for Rust beta, Inertia v3 + Svelte) on the shared PostgreSQL database, with feature parity with `react/` and `angular/`.
Branch: `feat/laravel-rust-svelte` (created when T1 starts). Delivery strategy: `ask-on-risk`; forecast ~3,500 authored lines, so slices are needed. Test runner: `cargo test` (`#[laravel::test]`) for the server, Vitest for Svelte domain logic (assumption, confirm in T2).

## Specs

- **S1 — Framework and location.** User: "Quiero que revises la documentación oficial de laravel rust para ver como podemos hacer la migracion" and "Entonces vamos con inertia y svelte." The app lives in `rust/` at the repo root (layout rule from `docs/architecture.md`), is created with `laravel new rust --rust`, and runs with `laravel dev` (default `127.0.0.1:8000`). Requires Rust ≥ 1.99 and the Laravel CLI.
- **S2 — Frontend.** Inertia v3 with the official Svelte adapter (`@inertiajs/svelte`) replaces the React starter. Entry point uses `createInertiaApp` from `@inertiajs/svelte` (Inertia v3 client-side setup docs).
- **S3 — Shared database is untouchable.** The schema in `db/init/01-schema.sql` is the contract. Models map the existing tables (`products`, `variants`, `sales`, `sale_items`, `routes`, `route_items`, `stock_entries`) with `#[model(table = "...")]`. Default framework migrations (`users`, `sessions`, queue tables) are removed or not registered; sessions, cache and queue use non-database drivers. `laravel migrate` and `migrate:fresh` are never run against the shared database. `DATABASE_URL` is passed as an environment variable (no `.env` written by the agent).
- **S4 — API parity.** Same contract as `angular/src/server/api.ts`:
  - GET `/api/products`
  - GET `/api/dashboard?range&from&to` returning `{range,data}`
  - GET `/api/routes/active`
  - POST `/api/sales`
  - POST `/api/products`
  - PUT `/api/products/:id`
  - POST `/api/stock-entries`
  - POST `/api/routes`
  - POST `/api/routes/close`

  Business and validation errors return 400 `{ok:false,error}` with the same Spanish messages as the existing server actions (user decision L11). A sale inserts the sale and its items and decrements stock atomically (`db::transaction`). Dashboard ranges use the America/Lima time zone.
- **S5 — UI parity.** Same six screens, Spanish copy, titles and routes as the other implementations: `/`, `/carrito`, `/pos`, `/ruta`, `/inventario`, `/dashboard`. The quote cart generates the PDF client-side (jsPDF) and the WhatsApp order link.
- **S6 — Docs.** Root `README.md` and `docs/architecture.md` list `rust/` with its dev command and port; `rust/README.md` explains setup on the shared DB.

## Tasks

| ID | Specs | Task | Route | Status | Commit |
| --- | --- | --- | --- | --- | --- |
| T0 | S1 | Prerequisites: free disk space (user), `rustup update stable` (≥1.99), install the Laravel CLI | inline | [x] done: 161 GB free, rustc 1.100.1, Laravel CLI 0.5.3 | n/a (environment) |
| T1 | S1, S3 | Scaffold `rust/`, remove default migrations, non-DB drivers, connect to shared DB, `/up` health check | inline | [x] done: `cargo test` 2/2, `/up` 200 on shared DB, shared DB has no `migrations` table | 7fbf425 |
| T2 | S2 | Swap the React starter for Inertia + Svelte; layout shell (nav, theme toggle, brand) | inline | [x] done: RED→GREEN `tests/pages.rs` (component `Catalog/Index`, exact title, 404 fallback); svelte-check 0/0, `vp check` pass, `vp build` OK; served HTML has `lang="es"`, title, assets 200 | fd006e1 |
| T3 | S3, S4 | Models over the 7 tables; GET `/api/products`, GET `/api/routes/active`; HTTP tests with schema from `db/init/01-schema.sql` | inline | [x] done: RED (missing models) → GREEN `tests/api_reads.rs` 4/4; clippy clean; differential vs Angular on the real DB: `/api/products` (11), `/api/routes/active`, `/api/no-existe` identical JSON | 7f41cf3 |
| T4 | S4 | POST `/api/sales` (transaction), POST/PUT `/api/products`, POST `/api/stock-entries` | delegated (long-session backstop) | [x] done: RED 16/16 (404/405) → GREEN; `cargo test` 24/24 (parent re-ran), clippy 0 warnings, fmt clean; Risk item 1 + 4 → independent verifier pending | fa4170e |
| T5 | S4 | POST `/api/routes`, POST `/api/routes/close`; GET `/api/dashboard` (Lima time zone) | delegated (long-session backstop) | [x] done: RED 20/20 (404/405) → GREEN; `cargo test` 44/44 (parent re-ran), clippy 0, fmt clean; `/api/dashboard` identical to Angular on 13 read-only probes on the real DB; Risk items 1 + 4 → verifier pending | (this commit) |
| T6 | S5 | Pages: catalog and quote cart (jsPDF, WhatsApp) | inline | pending | — |
| T7 | S5 | Pages: POS and inventory | inline | pending | — |
| T8 | S5 | Pages: street route and dashboard | inline | pending | — |
| T9 | S6 | Docs and final verification of all specs | inline | pending | — |

Route evidence: no Writer trigger reason yet (units depend on each other in sequence); the parent works inline. Re-evaluate parallel writers at T6–T8, which are independent once T2–T5 exist.

## Log

- **L1 (2026-12-11, user, verbatim):** "Quiero que revises la documentación oficial de laravel rust para ver como podemos hacer la migracion, usa todas las herramientas que necesites como los mcp y gentle-ai"
- **L2 (2026-12-11, user, verbatim):** "podemos usar Inertia con svelte y astro?" — Answer: Svelte yes (official adapter, manual swap from the React starter); Astro has no official Inertia adapter, so it is out of scope for `rust/`.
- **L3 (2026-12-11, user, verbatim):** "Entonces vamos con inertia y svelte."
- **L4 (2026-12-11, user decision):** Install question → "Liberar espacio primero". Nothing installed yet. Environment: Rust 1.93.0 (needs ≥1.99), Laravel CLI missing, `psql` missing (use `docker exec catalogo-db psql` for schema loading if needed), disk C: 44 GB free.
- **L5 (2026-12-11, user, verbatim):** "usemos las heramientas de gentle-ai y los mcp porfavor." — Feature tracked with ODD (this document + Engram mirror `odd/laravel-rust-svelte/tasks`); docs researched with Context7 (`/inertiajs/docs`) and official pages.
- **L6 (research evidence):** Laravel for Rust 0.x beta since 2026-12-01 (laravel.com/blog/introducing-laravel-for-rust). API validation defaults to 422 `{message, errors}`; a handler can match `ValidationError::Invalid` to return a custom response (laravel.com/rust/docs/0.x/validation.md, verified). `migrate:fresh` drops all tables, including ones created outside Laravel (migrations.md). Inertia supports React, Vue and Svelte (laravel.com/inertia/docs/v3/client-side-setup). Windows support for `laravel dev` is not stated in the docs.
- **L7 (2026-12-11, user, verbatim):** "ya libere espacio" — T0: disk 161 GB free; `rustup update stable` → rustc 1.100.1; Laravel CLI 0.5.3 installed from the reviewed official script (cargo-dist installer, GitHub `laravel/cli-releases` v0.5.3). The CLI `--svelte` flag is PHP-only; Rust apps start with React (T2 swaps it manually). Crate: `laravel-rust` 0.3.0, bundled docs under the Cargo registry.
- **L8 (T1 evidence):** `laravel new rust --rust`. Removed the default users/cache/jobs migrations, the `User` model, auth and broadcast channels; Cargo features trimmed to `database-postgres`; nested `rust/.github` removed (GitHub only reads the repo root). One migration runs `include_str!("../../../db/init/01-schema.sql")` with `.unprepared()` (the bundled skill said `AnyTransaction`, but 0.3.0 requires `Transaction`). Tests use `TEST_DATABASE_URL` (default `catalogo_test`) and `refresh_database` creates `catalogo_test_N` copies; the shared `catalogo` DB still has only its 7 tables. Runtime: real env vars override `rust/.env` (agent cannot edit `.env*`): `DB_CONNECTION=postgres DATABASE_URL=postgres://catalogo:catalogo@127.0.0.1:5432/catalogo SESSION_DRIVER=cookie CACHE_STORE=memory QUEUE_CONNECTION=sync cargo run -- serve`; `/up` 200, `/api/version` 200. `rust/.env.example` is not committed because the agent cannot inspect it.
- **L9 (T1 review):** `gentle-ai review assess` on 7fbf425 → `high` (hot_path auth skill doc, package.json scripts); native review stopped at collect `intended_untracked_selection_required` (untracked: README.md, docs/architecture.md, rust/.env.example) and the selection JSON shape is unpublished (same blocker as the Angular migration). Recorded as unavailable; decision pending with the user.
- **L10 (T2 evidence):** React removed; `@inertiajs/svelte` 3.11, `svelte` 5.60, `@sveltejs/vite-plugin-svelte` 7.3, `svelte-check` 4.7, fonts via `@fontsource-variable`, theme CSS ported from `angular/src/styles.css`, public assets copied from `angular/public`. Entry `resources/js/app.ts` resolves `./pages/**/*.svelte` (typed with `ResolvedComponent`) and enables `serverHead: true`; pages use a persistent layout (`<script module>` export). Titles are set server-side with `head::merge(Head::new().exact_title(..))` (default template would append " · app name"). The cart badge in the nav moves to T6 with the cart store. Browser rendering not yet checked visually.
- **L11 (2026-12-11, user decision):** API errors → "Igual que las otras (Recommended)": 400 `{ok:false,error}` with the same Spanish messages, not the framework default 422.
- **L12 (T3 evidence):** Models `Product`, `Variant`, `ShopRoute` (`routes` table; avoids shadowing the router's `Route`), `RouteItem` with `i32` keys, `Decimal` numerics, `#[default]` on DB-defaulted columns. Responses use camelCase DTOs; `support::json::money` turns `Decimal` into JSON numbers, `iso_timestamp` matches `Date#toISOString()`, `api_error` builds `{ok:false,error}`. Query filter method is `.filter(..)`. Unknown GET `/api/*` → 404 `{ok:false,error:"Recurso no encontrado."}` via an api fallback; non-GET unknown URIs keep the framework JSON 404 (fallbacks only handle GET/HEAD, routing.md).
- **L13 (T4 evidence, delegated writer):** Models `Sale`, `SaleItem`, `StockEntry`; actions in `src/actions/{sales,inventory}.rs`; handlers `sales`, `products::{store,update}`, `stock_entries`. Business errors inside `db::transaction` are a private `Rejected` error (forces rollback) recovered with `downcast_ref`. Malformed JSON: framework parses the body before handlers, so a `reject_malformed_json` route middleware (in `support/json.rs`) maps it to 400 "Solicitud no válida." / 413. Money math uses `f64` like JS (`Decimal::round` is half-even). Known deviations: body limit 2 MB vs Express 100 kB; only `variants` rows are locked (`lock_for_update`); whole numbers serialize as `30.0`. Rollback proven by a test (failed update leaves product unchanged and removes the variant created earlier in the same request).
- **L14 (T5 evidence, delegated writer):** `actions/routes.rs` (dispatch, close) reuses a shared `insert_sale` extracted from `actions/sales.rs` (sales tests unchanged); `actions/dashboard.rs` + `support/date_range.rs` port `resolveRange` and the loader (es-PE labels, buckets, previous period) with `AT TIME ZONE 'America/Lima'` SQL; query params read from the raw URI (the framework query reader trims and nulls empty values). Deviations: items ordered by id for deterministic rejection messages (reference order is unspecified); only `variants` locked; dashboard queries run sequentially. ~1,800 lines (≈1,000 tests) — exceeds the 400 heuristic because of the dashboard port.
- **Next step:** verifier results for T4 and T5, then T6 (Svelte pages). The repo reorganization (`react/`, `angular/`, `docs/`) stays staged and uncommitted until the user asks.

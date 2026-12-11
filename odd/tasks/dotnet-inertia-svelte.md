# Feature: .NET 11 implementation (ASP.NET Core + Inertia + Svelte)

Objective: a fourth implementation of the shop in `dotnet/` on ASP.NET Core 11 Minimal APIs with the Inertia.Net v3 adapter, reusing the Svelte frontend of `rust/`, on the shared PostgreSQL database, then benchmark it against Rust.
Branch: `feat/dotnet-inertia-svelte` (from `feat/laravel-rust-svelte` @ 1fbb494). Delivery: ask-on-risk. Test runners: `dotnet test` (xUnit + WebApplicationFactory), `vp test` (frontend, copied from rust/).

## Specs

- **S1** — "Y si ahora creamos un proyecto con .NET 11 y asi compararlo con Rust." A self-contained `dotnet/` folder targeting `net11.0` (SDK 11.0.x installed via winget).
- **S2** — UI choice (user, L2): "ASP.NET + Inertia + Svelte (Recomendado)": "Reutiliza el frontend Svelte de Rust y cambia solo el backend." Server adapter: `Inertia.Net` (Inertia v3 protocol; ships net11.0 assemblies). The Svelte pages, components and domain code are copied from `rust/resources/js` (implementations stay self-contained; no imports across folders).
- **S3** — Same screens, titles and behavior as `rust/` and `angular/`: `/`, `/carrito`, `/pos`, `/inventario`, `/ruta`, `/dashboard`, with the same Inertia component names and props.
- **S4** — Same JSON API and error contract as the other implementations: GET `/api/products`, `/api/routes/active`, `/api/dashboard`; POST `/api/sales`, `/api/products`, `/api/stock-entries`, `/api/routes`, `/api/routes/close`; PUT `/api/products/{id}`. Errors: 400 `{ok:false,error}` with the same Spanish messages; 500 `{ok:false,error:"Error interno del servidor."}`; malformed JSON 400 "Solicitud no válida."; unknown method/path 404 `{ok:false,error:"Recurso no encontrado."}`. Writes are transactional with the same row locking as `rust/`.
- **S5** — Shared database `catalogo` is never migrated or written by tooling; tests use a separate database built from `db/init/01-schema.sql`.
- **S6** — Inertia SSR works (port 13714) so pages can be compared like for like.
- **S7** — Benchmark against Rust with the same method as the previous comparison (production builds, GET only, 50 connections, 2 s warm-up + 10 s per route, one app at a time): pages `/`, `/pos`, `/dashboard` with SSR, API `/api/products`, `/api/dashboard`, and memory.
- **S8** — Tooling (user, L3): "detengamos las ejecuciones y usemos todas las herramientas como mcp y gentle-ai." Use Context7 for docs, Engram for memory, gentle-ai ODD tracking and native review.

## Tasks

| ID | Specs | Task | Route | Status | Evidence / commit |
| --- | --- | --- | --- | --- | --- |
| T0 | S1, S8 | Stop running apps; install .NET 11 SDK; verify Inertia.Net version and net11.0 support | inline | done | apps stopped; SDK 11.0.101; plan c97ab8a |
| T1 | S1, S2, S5 | Scaffold `dotnet/` app + xUnit test project on `catalogo_dotnet_test` | inline (app) + delegated (tests, context backstop) | done | 339066f, 67c04ed; dotnet test 57/57; vp test 60/60 |
| T2 | S3, S4 | Read API + pages with props (catalog, quote, active route) | inline | done | 339066f + parity fixes 67c04ed |
| T3 | S4 | Write API: sales, products, stock entries (transactions, locks, messages) | inline | done | 339066f + parity fixes 67c04ed |
| T4 | S3, S4 | Routes dispatch/close + dashboard (America/Lima ranges) + remaining pages | inline | done | 339066f + parity fixes 67c04ed |
| T5 | S6 | SSR build and run | inline | done | build:ssr; 100% server-rendered with INERTIA_SSR_MAX_ACTIVE=0 (c3c8a19) |
| T6 | S7 | Benchmark .NET vs Rust, comparison table | inline | done | see L7 |
| T7 | S1, S8 | Docs and native review | inline | done | dotnet/README.md c3c8a19; root README + architecture rows uncommitted with the reorg; assess c97ab8a..c3c8a19: medium, under_budget, no review due |

## Log

- **L1 (2026-12-11, user):** "Y si ahora creamos un proyecto con .NET 11 y asi compararlo con Rust."
- **L2 (user decision):** "ASP.NET + Inertia + Svelte (Recomendado)".
- **L3 (user):** "Para ese proyecto, detengamos las ejecuciones y usemos todas las herramientas como mcp y gentle-ai."
- **L4 (research):** .NET 11 GA on 2026-11-10, STS (devblogs.microsoft.com/dotnet/?p=61205; infoq.com/news/2026/11/dotnet-11-release). Installed SDKs were 9.0.308 and 10.0.403; winget package `Microsoft.DotNet.SDK.11` 11.0.101. Context7 has no Inertia.Net entry (only `/kapi2289/inertiacore`), so the README was read: `Inertia.Net` 1.13.4, Inertia v3 only, `net10.0` + `net11.0` assemblies; `AddInertia`/`UseInertia`, `Render("Component", props)` returning `IResult`; root view `app.html` with `@inertia`, `@inertiaHead`, `@vite(...)`; manifest `wwwroot/build/.vite/manifest.json`, hot file `wwwroot/hot`; SSR `o.Ssr.Mode = SsrMode.Preferred`, default URL `http://127.0.0.1:13714`; camelCase props; asset version = SHA-256 of the manifest.
- **L5 (user):** "continua, pero antes dale commit." Committed only the plan (c97ab8a); the repo reorganization stays staged.
- **L6:** Backend ported from rust/ to C# inline before tests (deviation from test-first: the parity tests are the Rust suite, ported next). GET smoke on :5080 against the shared DB passed. Test port (57 Rust tests → xUnit, test DB `catalogo_dotnet_test`) delegated under the context backstop.
- **L7 (benchmark, 50 conn, 10 s, GET, 0 errors):** pages with SSR, req/s .NET vs Rust: `/` 1234 vs 1032, `/pos` 1199 vs 1164, `/dashboard` 968 vs 1064. API: `/api/products` 8971 vs 6770, `/api/dashboard` 3901 vs 2735. Memory: .NET 139 MB + Node SSR 249 MB; Rust 47 MB + Node SSR 93 MB. With Inertia.Net's default SSR limit (8 active, 32 queued, 250 ms) most pages fell back to client rendering under load (93k skips), so the fair run sets INERTIA_SSR_MAX_ACTIVE=0.
- **Next step:** none; push/PR is the user's decision.

# Feature: Go implementation (net/http + gonertia + Svelte)

Objective: a fifth implementation of the shop in `go/` on Go 1.27 `net/http` with the gonertia v3 Inertia adapter and pgx, reusing the Svelte frontend of `rust/`, on the shared PostgreSQL database, then benchmark it against Rust and .NET.
Branch: `feat/go-inertia-svelte` (from `main` @ 21bc8d2). Delivery: ask-on-risk. Test runners: `go test .`, `vp test` (frontend, copied from rust/).

## Specs

- **S1** — "estaba pensando probar con GO." / "si arma GO como una nueva rama y con el mismo flujo que .NET, tambien actualicemos GO que sea compatible con gonertia." A self-contained `go/` folder on a new branch, following the same flow as `dotnet/`: plan, code, ported tests, SSR, benchmark, docs, review.
- **S2** — Go toolchain updated and compatible with gonertia: gonertia v3.0.0 requires `go 1.23`; Go upgraded from 1.27.0 to 1.27.5 (latest) via winget.
- **S3** — Same screens, titles, Inertia component names and props as `rust/` and `dotnet/`: `/`, `/carrito`, `/pos`, `/inventario`, `/ruta`, `/dashboard`, plus the Error page for 404.
- **S4** — Same JSON API and error contract as the other implementations: GET `/api/products`, `/api/routes/active`, `/api/dashboard`; POST `/api/sales`, `/api/products`, `/api/stock-entries`, `/api/routes`, `/api/routes/close`; PUT `/api/products/{id}`. Errors 400 `{ok:false,error}` with the same Spanish messages; 500 "Error interno del servidor."; malformed JSON 400 "Solicitud no válida."; unknown method/path 404 "Recurso no encontrado.". Same transactions and row locks.
- **S5** — The shared database `catalogo` is never migrated or written by tooling; tests use `catalogo_go_test` built from `db/init/01-schema.sql`.
- **S6** — Inertia SSR works (port 13714) for a like-for-like page comparison.
- **S7** — Benchmark with the same method (production builds, GET only, 50 connections, 2 s warm-up + 10 s per route, one app at a time): pages `/`, `/pos`, `/dashboard` with SSR, API `/api/products`, `/api/dashboard`, and memory; compared with Rust and .NET.
- **S8** — Same tooling as .NET: gentle-ai ODD tracking and assessment, Engram memory, docs (`go/README.md`, root README row).

## Tasks

| ID | Specs | Task | Route | Status | Evidence / commit |
| --- | --- | --- | --- | --- | --- |
| T0 | S1, S2 | Upgrade Go, verify gonertia v3 (Inertia v3 docs, `go 1.23`), branch | inline | done | go1.27.5; gonertia v3.0.0 |
| T1 | S1, S3, S4 | Scaffold `go/` (net/http, gonertia + Vite, pgx, copied Svelte frontend) and port the backend from `dotnet/`/`rust/` | inline | done | 5c524e9 (frontend copy), ca7ce78 (backend) |
| T2 | S3, S4, S5 | Port the 57 integration tests to `go test` on `catalogo_go_test`; fix parity gaps | inline | done | 63822d4 (57/57; money-format mutation fails 5) |
| T3 | S6 | SSR build and run | inline | done | all pages `data-server-rendered`, one `<title>`; see L5 |
| T4 | S7 | Benchmark Go vs Rust vs .NET | inline | done | see L6 |
| T5 | S8 | Docs and gentle-ai assessment | inline | done | docs commit; see L7 |

## Log

- **L1 (2026-12-16, user):** "estaba pensando probar con GO."
- **L2 (user):** "si arma GO como una nueva rama y con el mismo flujo que .NET, tambien actualicemos GO que sea compatible con gonertia."
- **L3 (research):** gonertia `github.com/romsar/gonertia/v3` v3.0.0 (2026-04-11), `go 1.23`, README links Inertia v3 docs (once props, flash data); built-in Vite helpers default to `public/build`; SSR via `inertia.WithSSR()` (default `http://127.0.0.1:13714`). The client's `serverHead: true` reads the `head` prop as an array of HTML strings, so Go sends `head: ["<title data-inertia=\"title\">…</title>"]`.
- **L4 (T1/T2):** 57 tests ported to `go test`; run `go test .`, not `./...`, because `node_modules` ships a Go package (`flatted`).
- **L5 (T3):** `npm run build:ssr` + `node bootstrap/ssr/app.js` + `INERTIA_SSR=true`; every page is server-rendered. gonertia has no SSR concurrency limit.
- **L6 (T4, 2026-12-16, 50 conn, 10 s, GET, 0 errors):** req/s Go vs Rust vs .NET measured the same day: `/` 1074 / 1043 / 1196, `/pos` 1201 / 1179 / 1175, `/dashboard` 1074 / 1027 / 987, `/api/products` 10690 / 6999 / 9474, `/api/dashboard` 6359 / 2747 / 3830. Memory: Go 40 MB, Rust 47 MB, .NET 119 MB (+ Node SSR ~86 MB each). Rust needs `DB_CONNECTION=postgres SESSION_DRIVER=cookie` and the `localhost` host; .NET needs an absolute `--contentRoot` or SSR is silently skipped.
- **L7 (T5):** `go/README.md`, root README (layout, run, tests, performance) and `docs/architecture.md` updated.
- **L8 (review):** the whole branch exceeded gentle-ai's reviewer budget, so history was split (frontend copy / backend / tests / docs; old history in `backup/go-inertia-svelte-pre-split`). Backend commit ca7ce78 reviewed with risk + reliability lenses: approved, acknowledged (lineage review-042b2b409a8e9c49). Non-blocking advisories, deferred: two route dispatches racing when no route is active (same pattern as `rust/`), a variant id from another product is ignored silently on update, `server.go` hardening notes, and `dateranges.go` tests (covered by the dashboard tests in the next commit).

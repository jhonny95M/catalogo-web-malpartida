# Repository architecture

One product (catalog, quote cart, POS, street route, inventory and sales dashboard) with one
implementation per technology. Every implementation is a top-level folder named after its stack and
shares the same PostgreSQL database.

## Folders

| Folder | Contents |
| --- | --- |
| `react/` | Next.js 16 + React 19 implementation, with its own `package.json`, lockfile and `node_modules` |
| `angular/` | Angular 22 SSR + Express implementation, with its own `package.json`, lockfile and `node_modules` |
| `rust/` | Laravel for Rust + Inertia v3 + Svelte 5 implementation, with its own `Cargo.toml`, `package.json` and lockfiles |
| `dotnet/` | ASP.NET Core 11 + Inertia.Net + Svelte 5 implementation (frontend copied from `rust/`), with its own solution, `package.json` and lockfile |
| `go/` | Go net/http + gonertia + Svelte 5 implementation (frontend copied from `rust/`), with its own `go.mod`, `package.json` and lockfile |
| `db/init/` | Shared schema and seed, run once by the Postgres container |
| `scripts/` | Database backup and restore (PowerShell) |
| `docs/` | Project documentation |
| `odd/` | Feature documents and work logs used by the development workflow |
| `backups/` | Backup output (git-ignored) |
| `docker-compose.yml` | Shared PostgreSQL service |

Rules:

- An implementation folder is self-contained: nothing in `react/` imports from `angular/` or the
  other way round, and there is no root-level package manifest.
- The schema in `db/init/` is the contract every implementation respects. Change it there, never
  inside an implementation folder.
- Each implementation reads the connection string from `DATABASE_URL` (environment variable or its
  own git-ignored env file: `react/.env.local`, `angular/.env`, `rust/.env`).
- No implementation runs migrations against the shared database. `rust/` builds its test databases
  from `db/init/01-schema.sql`; never run `laravel migrate` or `migrate:fresh` on `catalogo`.

## Adding another implementation

1. Create a top-level folder named after the stack, for example `python/`, `go/` or `vue/`.
2. Keep it self-contained: its own dependency manifest, lockfile, README and tests.
3. Connect to the shared database through `DATABASE_URL`; do not copy or fork `db/init/`.
4. Cover the same screens and API behavior as the existing implementations.
5. Add it to the table in the root `README.md` with its dev command and a port no other
   implementation uses.

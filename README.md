# Inversiones Malpartida — Catalog, POS and sales control

One product, one implementation per technology, one shared PostgreSQL database.

```text
.
├── react/               # Next.js 16 + React 19 (original implementation)
├── angular/             # Angular 22 SSR + Express REST API
├── rust/                # Laravel for Rust + Inertia + Svelte 5
├── dotnet/              # ASP.NET Core 11 + Inertia.Net + Svelte 5
├── db/init/             # Shared schema and seed
├── scripts/             # Database backup / restore
├── docs/                # Documentation (start with docs/architecture.md)
├── odd/                 # Feature documents and work logs
└── docker-compose.yml   # Shared PostgreSQL service
```

| Implementation | Dev command (from its folder) | URL |
| --- | --- | --- |
| `react/` | `pnpm install && pnpm dev` | http://localhost:3000 |
| `angular/` | `pnpm install && pnpm start` | http://localhost:4200 |
| `rust/` | `npm install && npm run dev` (see [rust/README.md](rust/README.md)) | http://localhost:8000 |
| `dotnet/` | see [dotnet/README.md](dotnet/README.md) | http://localhost:5080 |

## Quick start

1. Start Postgres from the repository root: `docker compose up -d db`.
2. Set `DATABASE_URL=postgres://catalogo:catalogo@localhost:5432/catalogo`, as an environment
   variable or in the implementation's git-ignored env file (`react/.env.local`, `angular/.env`, `rust/.env`). The Rust app also needs
   `DB_CONNECTION=postgres`.
3. Run the dev command of the implementation you want from its folder.

To add an implementation in another language, follow
[docs/architecture.md](docs/architecture.md#adding-another-implementation).

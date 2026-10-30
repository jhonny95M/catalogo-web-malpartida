# Angular 22 migration

Objective: build an Angular 22 version of the Next 16 catalog app in `angular-app/`, side by side with Next. Branch: `feat/angular-22-migration`.
Delivery strategy: ask-on-risk. Test runner: Angular CLI default (`ng test`), verified per task.

## Specs

- S1: "Se quiere tener una version y/o conversión de este proyecto a Angular 22" — Angular version is `@angular/cli` 22.x (latest stable 22.2.5, verified 2026-10-30).
- S2: "todo ayudate con esta documentacion mcp que te ayudara "https://angular.dev/ai/mcp" para la correcta implementación" — register the Angular CLI MCP server (`npx -y @angular/cli mcp`) for the project and follow its best practices (`get_best_practices`, `search_documentation`).
- S3: Backend = "Angular SSR + Express (Recommended)" — REST endpoints in the Angular SSR Express server replace the Next server actions (`app/actions/inventory.ts`, `routes.ts`, `sales.ts`) and server data loaders (`lib/catalog-data.ts`, `lib/dashboard-data.ts`, `lib/route-data.ts`), reusing the Drizzle schema against the same Postgres (docker-compose).
- S4: Placement = "Carpeta nueva al lado (Recommended)" — new `angular-app/` folder; the Next project stays untouched.
- S5: Feature parity with the Next pages: catalog (`/`), `/carrito`, `/dashboard`, `/inventario`, `/pos`, `/ruta`, quote, plus layout (nav, theme toggle, cart state). Assumption: same Tailwind 4 visual design and Spanish UI copy as today.

## Tasks

- [x] T1 (S1, S2, S4) Scaffold Angular 22 SSR app in `angular-app/` with Tailwind 4; register Angular MCP. Route: inline. Evidence: `pnpm build` OK, `pnpm test` 2/2 passed. Commit: see Log L6.
- [x] T2 (S3) Port DB layer (Drizzle schema, pool) and REST API in Express server: products, dashboard, inventory, sales, routes. Route: inline. Evidence: HTTP probes vs real DB (see L7), `pnpm test` 2/2.
- [x] T3 (S5) Shell: layout, nav, theme toggle, cart service (signals), shared UI (button, modal, stepper, page header). Route: inline. Evidence: RED (missing modules) → GREEN `pnpm test` 8/8; build OK; SSR probes (see L8).
- [x] T4 (S5) Catalog page + cart page + quote/WhatsApp. Route: inline. Evidence: RED (missing modules) → GREEN `pnpm test` 22/22; SSR probes (see L9).
- [x] T5 (S5) POS page + sale ticket (jsPDF). Route: inline. Evidence: RED (missing modules) → GREEN `pnpm test` 30/30; SSR `/pos` 23 tiles = 23 DB variants (see L10).
- [ ] T6 (S5) Inventory page + product form and stock entry modals. Route: inline.
- [ ] T7 (S5) Route page (dispatch, closing, flex price). Route: inline.
- [ ] T8 (S5) Dashboard (KPIs, chart, top products, low stock, date range). Route: inline.

## Log

- L1 (2026-10-30, user): "Se quiere tener una version y/o conversión de este proyecto a Angular 22, pero todo ayudate con esta documentacion mcp que te ayudara "https://angular.dev/ai/mcp" para la correcta implementación. Si tienes pregunta hazlo. Sugiero usar "gentle-ai""
- L2 (2026-10-30, user): backend → "Angular SSR + Express (Recommended)".
- L3 (2026-10-30, user): placement → "Carpeta nueva al lado (Recommended)".
- L4 (2026-10-30): `npx @angular/cli@22.2.5` refuses: "The Angular CLI requires a minimum Node.js version of v22.22.3 or v24.15.0 or v26.0.0." Installed Node is v24.13.1 (no nvm/fnm/volta). T1 blocked pending user decision on Node upgrade.
- L5 (2026-10-30, user): Node → "Actualizar con winget (Recommended)". winget LTS channel installed Node v26.13.0 (not 24.x); Angular 22 accepts ≥26.0.0.
- L6 (2026-10-30): T1 scaffolded with `ng new angular-app --ssr --style tailwind --routing --zoneless --package-manager pnpm --ai-config claude-code --test-runner vitest`. Default server route is `RenderMode.Prerender` for `**`; T2 must switch DB-backed routes to `RenderMode.Server`. Next: T2.
- L7 (2026-10-30): T2 done. Server actions copied verbatim via sed into `src/server/actions` (only imports changed, `revalidatePath` removed); loaders into `src/server/data`; pure domain (`products`, `cart`, `date-range`) into `src/domain`. Probes on built server: GET products (11), dashboard, routes/active OK; rejected POSTs return 400 with the original Spanish messages; malformed JSON now `400 Solicitud no válida.` (was HTML stack trace); unknown `/api/*` 404; SSR `/` 200 on localhost, 400 for `Host: evil.com`. Exception to RED-first: no isolated DB for automated integration tests; validation logic is unchanged copied code. `.env*` writes are denied by a user rule, so `DATABASE_URL` is documented in README instead of `.env.example`. Next: T3 (needs Angular CLI MCP active: restart Claude Code session).
- L8 (2026-10-30): Session restarted; Angular CLI MCP still not loaded natively (likely pending project MCP approval in `/mcp`), so it is used over stdio. T3 done: `CartService`/`ThemeService` with `@Service()` (verified in @angular/core 22 types), `AppNav` (RouterLinkActive + `@lucide/angular` icons), `BrandMark`/`BrandLogo`, `ThemeToggle`, shared `PageHeader`/`Modal`/`QuantityStepper`, theme init script in `index.html` (same `theme` localStorage key as next-themes), global theme CSS ported (shadcn css dropped: only its unused Button used it), fonts via `@fontsource-variable`, assets copied to `public/`. Unmigrated routes use temporary `PendingPage`. Probes: `/`, `/carrito`, `/dashboard` 200, unknown → 302 to `/`, `/inventario` SSR title `Inventario — Inv. Malpartida` with `aria-current="page"`, `/products/hilo.png` 200. Next: T4.
- L9 (2026-10-30): T4 done. Catalog filter extracted to `src/domain/catalog.ts` (+ `search.ts` `normalize`, shared with POS/inventory/route later); `quote.ts` copied verbatim; `jspdf` added. Pages: `pages/catalog/*` (header, banner, tiles, sidebar, product card, WhatsApp bar) and `pages/quote/quote-page`. Data via `httpResource('/api/products')`: verified in `@angular/platform-server` 22 that relative URLs resolve against the request origin during SSR, and the response travels in `ng-state` (no refetch on hydration). Tests caught NgOptimizedImage NG02952 (px in `sizes`) → fixed thumbnails use width/height. Lucide `class` is an input: dynamic icon classes go in one `[class]` expression. Added a load-error message (client fetch can fail; Next had none). Carrito title fixed to `Cotizador y carrito — Inv. Malpartida`. SSR probes: `/` renders 11 real products, `/carrito` empty state, banner 200; build has 0 warnings (jsPDF CommonJS deps allow-listed). Next: T5.
- L10 (2026-10-30): T5 done. `core/api-client.ts` (`ApiClient.send`) maps `400 { ok:false, error }` to values like the old server actions and network failures to a generic message; `core/api-types.ts` re-exports contract types from the server modules (type-only). POS page + `SaleTicketDialog` ported; after a successful sale the products resource reloads (replaces Next `revalidatePath`). jsdom lacks `HTMLDialogElement.showModal` → test-only polyfill in `src/testing/setup.ts` (angular.json `test.options.setupFiles`). No real sale was posted against the user's DB (would mutate stock); sale flow covered by HttpTestingController tests. Title kept `POS · Ventas mostrador — Inv. Malpartida`. Next: T6.

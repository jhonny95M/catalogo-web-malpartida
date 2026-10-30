# AngularApp

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 22.2.5.

## Development server

To start a local development server, run:

```bash
ng serve
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests with the [Vitest](https://vitest.dev/) test runner, use the following command:

```bash
ng test
```

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.

## Database (Angular SSR + Express API)

The Express server in `src/server.ts` exposes a REST API under `/api` (replacing the Next.js server actions) backed by the Postgres service in `../docker-compose.yml`.

1. Start Postgres: `docker compose up -d db` (from the repository root).
2. Provide `DATABASE_URL`, either as an environment variable or in an `angular-app/.env` file (git-ignored), for example:
   `DATABASE_URL=postgres://catalogo:catalogo@localhost:5432/catalogo`
3. Run `pnpm start` (dev) or `pnpm build && pnpm serve:ssr:angular-app`.

Only `localhost` is an allowed SSR host (`angular.json` → `security.allowedHosts`). Add production hostnames there or via `NG_ALLOWED_HOSTS`.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/products` | Catalog with variants |
| GET | `/api/dashboard?range=week\|month\|custom&from&to` | Dashboard data and resolved range |
| GET | `/api/routes/active` | Active delivery route or `null` |
| POST | `/api/sales` | Register a sale (POS / cart) |
| POST | `/api/products` | Create product |
| PUT | `/api/products/:id` | Update product |
| POST | `/api/stock-entries` | Add stock entry |
| POST | `/api/routes` | Dispatch a route |
| POST | `/api/routes/close` | Close a route |

Validation failures answer `400 { ok: false, error }`; success answers `200 { ok: true, ... }`.

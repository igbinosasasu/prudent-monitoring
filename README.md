# Prudent Monitoring

Monitoring of investor-financed trades in agriculture, commodities and mining.
This is the foundation: a NestJS API and a Next.js web app in one pnpm and
Turborepo workspace. The web app reaches the API on its own origin through a
rewrite, and the home page shows the API's health.

## Layout

```text
apps/api              NestJS with Nestia, port 3001, every route under /api
apps/web              Next.js App Router, Tailwind, port 3000
packages/api-client   typed client generated from the API controllers
packages/domain       business rules as pure functions, no framework
packages/db           Drizzle schema, migrations and database tests
packages/ui           shared components and theme
packages/config       shared ESLint and TypeScript settings
docs/deployment.md    Railway and Vercel setup
```

## Setup from a fresh clone

Needs Node 24 (`.nvmrc`), pnpm 10.33.4 through Corepack, and Docker.

```bash
corepack enable
docker compose up -d --wait
pnpm install
pnpm bootstrap
pnpm dev
```

`pnpm bootstrap` creates `.env` from `.env.example` if it does not exist, then
applies the database migrations. Open http://localhost:3000.

PostgreSQL listens on host port 5433, not 5432, so a `DATABASE_URL` on this
machine cannot reach another project's database by accident. The container
creates both `prudent` and `prudent_test`.

## Commands

| Command             | What it does                                       |
| ------------------- | -------------------------------------------------- |
| `pnpm dev`          | API and web in watch mode                          |
| `pnpm build`        | Builds every package                               |
| `pnpm lint`         | ESLint. Any error fails                            |
| `pnpm typecheck`    | TypeScript across every package                    |
| `pnpm test`         | Unit tests                                         |
| `pnpm test:int`     | API and database integration tests                 |
| `pnpm format`       | Formats with Prettier. CI runs `pnpm format:check` |
| `pnpm generate:api` | Regenerates the client after a controller changes  |
| `pnpm db:generate`  | Writes a migration after a schema change           |
| `pnpm db:migrate`   | Applies pending migrations to `DATABASE_URL`       |

The generated client is committed. CI regenerates it and fails if anything
differs, so a controller change and its client always land together.

## Database

The schema is in `packages/db/src/schema` and changes only through migration
files in `packages/db/drizzle`, never by pushing the schema. After editing the
schema, run `pnpm db:generate`, read the SQL it wrote, and commit both.
Rules that a CHECK cannot express, such as the append-only ledgers, are
written by hand in their own migration (`pnpm db:generate --custom`).

The database tests run only against a database named `prudent_test`. They
drop and rebuild its schema on every run and refuse any other name.

# Prudent Monitoring

Monitoring of investor-financed trades in agriculture, commodities and mining.
This is the foundation: a NestJS API and a Next.js web app in one pnpm and
Turborepo workspace. People sign in, land in the portal for their role
(Prudent, investor or investee), and see the transactions they are allowed to
see. The web app reaches the API on its own origin through a rewrite, so the
session cookie belongs to the web app.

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

`pnpm bootstrap` creates `.env` from `.env.example` in `apps/api`, `apps/web`
and `packages/db` where one does not exist,
applies the database migrations and seeds the demo people. Open
http://localhost:3000 and sign in.

The API refuses to start, and names what is missing, unless `DATABASE_URL`,
`BETTER_AUTH_SECRET` (32 or more characters), `WEB_ORIGIN` and `PORT` are set.

## Demo accounts

`pnpm db:seed` creates the organisations, commodities and these people, all
with the password in `SEED_PASSWORD` (12 or more characters, never printed).
It skips anyone who exists, so running it twice is safe. It creates no
transactions, so the lists start empty.

| Email                             | Role             | Organisation      |
| --------------------------------- | ---------------- | ----------------- |
| `analyst@prudent.example`         | Prudent analyst  |                   |
| `verifier@prudent.example`        | Prudent verifier |                   |
| `second.verifier@prudent.example` | Prudent verifier |                   |
| `investor.a@capital.example`      | Investor         | Investor A        |
| `investor.b@capital.example`      | Investor         | Investor B        |
| `alpha@commodities.example`       | Investee         | Alpha Commodities |
| `horizon@trading.example`         | Investee         | Horizon Trading   |
| `meridian@minerals.example`       | Investee         | Meridian Minerals |

## Who sees what

Every API route declares the roles that may use it, or that it is public; a
route that declares neither is refused. Only `/api/health` is public. Prudent
sees every transaction, an investee sees its own, and an investor sees those it
has invested in, including closed investments, with its own outstanding
principal only. A record outside someone's view answers 404, exactly as if it
did not exist. Requests that change data are accepted only from `WEB_ORIGIN`.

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
| `pnpm test`         | Unit tests (Vitest)                                |
| `pnpm test:int`     | Database, then API, integration tests              |
| `pnpm db:seed`      | Creates the demo organisations and people          |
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
drop and rebuild its schema on every run and refuse any other name. The API
integration tests reuse the same helpers from `@prudent/db/testing`, run the
compiled API from `apps/api/dist` against that database, and run after the
database tests, never alongside them.

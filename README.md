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
packages/market-data  outside price sources: IMF prices and the NGN rate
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
transactions.

`pnpm demo:seed` then adds the brief's three transactions on an empty
database, through the API's own services, each step taken by the person who
would take it, so every figure, alert and audit event is produced by the real
rules. Dates sit around the day it runs. To start again from nothing:

```bash
ALLOW_DEMO_RESET=true pnpm demo:reset
```

That drops every table in `DATABASE_URL`, migrates, seeds the people and runs
the demo. It refuses to run without `ALLOW_DEMO_RESET=true`.

| Transaction | Investor   | State after the demo                                                                    |
| ----------- | ---------- | --------------------------------------------------------------------------------------- |
| Alpha       | Investor A | ₦100m, ₦20m repaid; 80 of 100 t; published; 20% shortfall alert with one recommendation |
| Horizon     | Investor A | ₦50m, nothing repaid; 76 of 80 t; report in review, written by the analyst              |
| Meridian    | Investor B | ₦60m, ₦10m repaid; 58 of 60 t; published; healthy, cover 1.39                           |

Investor A's outstanding exposure reads ₦130m and Investor B's ₦50m. Horizon's
report waits for a verifier: sign in as `verifier@prudent.example` to verify
and publish it. Evidence files are tiny PDFs that say inside they are fictional.

Sesame (₦1,400,000 a tonne) and lithium (₦1,200,000) get prices marked
Simulated, because no outside source prices them. Soybeans have no price until
the API fetches the IMF figure, which it does when it starts. With the price of
24 Dec 2026, publishing Horizon gives a cover of 0.94 and opens a low-cover
alert; a later price can give a different figure.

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

Only Prudent records repayments, reversals, closings and recommendations. An
investor sees only its own repayments; the investee sees every repayment on its
transactions. Both read every recommendation on the alerts they can see. Risks
are re-checked when the API starts and every hour, so an overdue milestone
raises its alert without anyone acting; a Postgres advisory lock lets only one
API instance run the check at a time.

## Prices

Soybeans come from the IMF's monthly prices in US dollars per tonne
(G001.PSOYB.USD.M, no key), and the naira rate from
https://open.er-api.com, shown with the "Rates By Exchange Rate API" link its
terms ask for. The dollar figure and the rate are stored as the sources gave
them and converted to kobo when read. The API refreshes when it starts and
then checks hourly, fetching anything last fetched over 24 hours ago, in the
background, so no page waits on an outside service. A failed fetch is logged
and the last price stays. Prudent can press Refresh now on `/prudent/prices`,
and records sesame and lithium prices there by hand. A price older than its
commodity's limit (45 days) is marked out of date. Each person sees prices
only for the commodities in their transactions. The tests answer every fetch
from saved responses in `packages/market-data/test/fixtures` and never call
the live services.

PostgreSQL listens on host port 5433, not 5432, so a `DATABASE_URL` on this
machine cannot reach another project's database by accident. The container
creates both `prudent` and `prudent_test`.

## Commands

| Command             | What it does                                                         |
| ------------------- | -------------------------------------------------------------------- |
| `pnpm dev`          | API and web in watch mode                                            |
| `pnpm build`        | Builds every package                                                 |
| `pnpm lint`         | ESLint. Any error fails                                              |
| `pnpm typecheck`    | TypeScript across every package                                      |
| `pnpm test`         | Unit tests (Vitest)                                                  |
| `pnpm test:int`     | Database, then API, integration tests                                |
| `pnpm db:seed`      | Creates the demo organisations and people                            |
| `pnpm demo:seed`    | Adds the three demo transactions to an empty database                |
| `pnpm demo:reset`   | Rebuilds the database with demo data (needs `ALLOW_DEMO_RESET=true`) |
| `pnpm format`       | Formats with Prettier. CI runs `pnpm format:check`                   |
| `pnpm generate:api` | Regenerates the client after a controller changes                    |
| `pnpm db:generate`  | Writes a migration after a schema change                             |
| `pnpm db:migrate`   | Applies pending migrations to `DATABASE_URL`                         |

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

# Prudent Monitoring

Prudent Monitoring helps investors follow the trades they finance in farm
produce and minerals. Prudent records each transaction for the business it
funds, visits the site and writes a monitoring report, and a second person
verifies the report before anyone outside Prudent sees it. Investors and
investees then see the published figures, the alerts the rules raise,
Prudent's recommendations, the repayments and the market prices, each only
for their own transactions.

| Live         | Address                                                          |
| ------------ | ---------------------------------------------------------------- |
| Web app      | https://prudent-monitoring-sasu.vercel.app                       |
| API docs     | https://prudent-monitoring-sasu.vercel.app/api/docs              |
| OpenAPI JSON | https://prudent-monitoring-sasu.vercel.app/api/docs/openapi.json |
| API health   | https://prudent-monitoring-production.up.railway.app/api/health  |

To try the API, open the docs on the web app's address, run **Sign in** with
a demo account below, then try any route.

```mermaid
flowchart LR
  B["Browser"] --> W["Next.js web app on Vercel"]
  W -- "/api" --> O
  subgraph API["NestJS API on Railway"]
    O["Origin check on changes"] --> G["Access guard"] --> C["Input check"] --> S["Service"]
  end
  S --> P[("PostgreSQL on Railway")]
  S --> R[("Private R2: evidence")]
  S -- "hourly" --> I["IMF prices"]
  S -- "hourly" --> X["Exchange rate service"]
  H["GitHub"] -- "every push" --> CI["GitHub Actions: lint, types, build, tests"]
  H -. "deploy from main" .-> W & API
```

How the tables relate is in the [data model](docs/data-model.md).

## Test it in ten minutes

The live password is shared privately. Every account below uses it.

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

1. **Investor A** (2 min). The home page reads ₦130m outstanding across Alpha
   and Horizon. Open Alpha: 80 of 100 t procured and a critical 20%
   procurement shortfall alert, with Prudent's recommendation. Check Prices.
   Then sign out.
2. **Investor B** (1 min). Only Meridian, ₦50m outstanding. Paste Alpha's
   address from step 1 into the browser: it answers "Transaction not found".
3. **Verifier** (2 min). Home shows Horizon's report waiting. Open it, read the
   findings and evidence, press Verify, then Publish. The publish preview
   shows the figures before and after. Publishing opens a low stock cover
   alert, because unsold soybeans at the live IMF price cover less than what is
   owed.
4. **Analyst** (3 min). On Horizon, add a recommendation to the new alert in
   the Risks tab, then record a repayment in the Money tab and watch the
   outstanding figure fall. Edit terms is gone now that a report is published.
   Activity lists every step, by whom and when. Prices shows the IMF series
   with its chart. Then press New transaction and type "alp" in Investee:
   Alpha's last deals appear, and "Use this deal" fills in the investors,
   commodity and milestones but never an amount, price or date. Type a
   principal and prices to watch the plan estimate and its warnings.
5. **Horizon** (2 min). The investee sees the published report, the alert,
   the recommendation and the repayment, and on Access, which investors can
   see its records and until when.

If someone has already published Horizon's report, its alert is open and the
outstanding figure may be lower.

## Architecture

- The web app is Next.js on Vercel, with three portals: Prudent, investor and investee.
- It forwards `/api/*` to a NestJS API on Railway, so the browser talks to one address.
- PostgreSQL on Railway holds the data; triggers keep the ledgers append-only.
- Evidence files sit in a private Cloudflare R2 bucket, served only through the API.
- Prices come from the IMF and ExchangeRate-API, checked hourly; business rules live in `packages/domain`.

## Run it locally

Needs Node 24 (`.nvmrc`), pnpm 10.33.4 through Corepack, and Docker.
PostgreSQL listens on host port 5433, not 5432, so a `DATABASE_URL` on this
machine cannot reach another project's database by accident. The container
creates both `prudent` and `prudent_test`.

```bash
corepack enable
docker compose up -d --wait
pnpm install
pnpm bootstrap
ALLOW_DEMO_RESET=true pnpm demo:reset
pnpm dev
```

`pnpm bootstrap` creates `.env` from `.env.example` in `apps/api`, `apps/web`
and `packages/db` where one does not exist, applies the migrations and seeds
the demo people. `pnpm demo:reset` then rebuilds the database with the
brief's three transactions. Open http://localhost:3000 and sign in with the
`SEED_PASSWORD` from `packages/db/.env`.

The API refuses to start, and names what is missing, unless `DATABASE_URL`,
`BETTER_AUTH_SECRET` (32 or more characters), `WEB_ORIGIN` and `PORT` are set.

## Commands

| Command             | What it does                                                         |
| ------------------- | -------------------------------------------------------------------- |
| `pnpm dev`          | API and web in watch mode                                            |
| `pnpm build`        | Builds every package                                                 |
| `pnpm lint`         | ESLint. Any error fails                                              |
| `pnpm typecheck`    | TypeScript across every package                                      |
| `pnpm test`         | Unit tests (Vitest)                                                  |
| `pnpm test:int`     | Database, then API, integration tests                                |
| `pnpm test:e2e`     | Browser tests, on their own database (see the developer guide)       |
| `pnpm db:seed`      | Creates the demo organisations and people                            |
| `pnpm demo:seed`    | Adds the three demo transactions to an empty database                |
| `pnpm demo:reset`   | Rebuilds the database with demo data (needs `ALLOW_DEMO_RESET=true`) |
| `pnpm format`       | Formats with Prettier. CI runs `pnpm format:check`                   |
| `pnpm generate:api` | Regenerates the client after a controller changes                    |
| `pnpm db:generate`  | Writes a migration after a schema change                             |
| `pnpm db:migrate`   | Applies pending migrations to `DATABASE_URL`                         |

## Documents

- [Technical overview](docs/technical-overview.md): the page to read first
- [Requirements](docs/requirements.md): each requirement of the brief and the test that proves it
- [Security](docs/security.md), [production roadmap](docs/production-roadmap.md) and [adding a risk rule](docs/adding-a-risk-rule.md)
- [Data model](docs/data-model.md): the tables, how they relate and the rules the database enforces
- [Developer guide](docs/development.md): layout, demo data, who sees what, prices, tests and the database
- Decisions: [money as whole numbers](docs/decisions/0001-money-as-whole-numbers.md), [report versions and verification](docs/decisions/0002-report-versions-and-verification.md), [access control](docs/decisions/0003-access-control.md), [hosting](docs/decisions/0004-hosting.md)
- [Design system](docs/design-system.md) and [deployment](docs/deployment.md)

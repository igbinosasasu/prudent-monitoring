# Developer guide

How the code is laid out, what the demo data contains, who sees what, how prices and tests work, and how the database changes. Setup and commands are in the [README](../README.md).

## Layout

```text
apps/api              NestJS with Nestia, port 3001, every route under /api
apps/web              Next.js App Router, Tailwind, port 3000
apps/e2e              Playwright browser tests
packages/api-client   typed client generated from the API controllers
packages/domain       business rules as pure functions, no framework
packages/market-data  outside price sources: IMF prices and the NGN rate
packages/db           Drizzle schema, migrations and database tests
packages/ui           shared components and theme
packages/config       shared ESLint and TypeScript settings
```

## Demo data

`pnpm db:seed` creates the organisations, commodities and people, all with the
password in `SEED_PASSWORD` (12 or more characters). It skips anyone who
exists, so running it twice is safe. It creates no transactions.

`pnpm demo:seed` adds the brief's three transactions to an empty database
through the API's own services, each step taken by the person who would take
it, so every figure, alert and audit event comes from the real rules. Dates sit
around the day it runs. `ALLOW_DEMO_RESET=true pnpm demo:reset` drops every
table in `DATABASE_URL`, migrates, seeds the people and runs the demo, and
signs everyone out. It refuses to run without `ALLOW_DEMO_RESET=true`.

| Transaction | Investor   | State after the demo                                                                               |
| ----------- | ---------- | -------------------------------------------------------------------------------------------------- |
| Alpha       | Investor A | ₦100m, ₦20m repaid; 45 t, then 80 of 100 t; published; 20% shortfall alert with one recommendation |
| Horizon     | Investor A | ₦50m, nothing repaid; 76 of 80 t; report in review, written by the analyst                         |
| Meridian    | Investor B | ₦60m, ₦10m repaid; 30 t, then 58 of 60 t; published; cover 1.39, price 11.1% below plan (warning)  |

Alpha and Meridian each have an earlier published visit about five weeks
before the latest, so the charts over time have two points.

| Commodity | Procurement | Projected selling | Today's price            | Below plan | Alert   |
| --------- | ----------- | ----------------- | ------------------------ | ---------- | ------- |
| Sesame    | ₦1,150,000  | ₦1,500,000        | ₦1,400,000, simulated    | 6.7%       | None    |
| Soybeans  | ₦520,000    | ₦700,000          | about ₦622,756, IMF feed | 11.0%      | Warning |
| Lithium   | ₦950,000    | ₦1,350,000        | ₦1,200,000, simulated    | 11.1%      | Warning |

The prices are the ones the demo already used, not chosen to raise an alert.
Horizon's alert opens only once its report is published.

Sesame (₦1,400,000 a tonne) and lithium (₦1,200,000) carry prices marked
Simulated. No free public sesame feed was found, and the IMF lithium price is
for 99% pure metal, not the product in Meridian's deal. Soybeans have no price
until the API fetches the IMF figure, which it does when it starts. With the
price of 24 Dec 2026, publishing Horizon gives a cover of 0.94 and opens a
low-cover alert; a later price can give a different figure. Evidence files are
tiny PDFs that say inside they are fictional.

## Who sees what

Prudent is one kind of user with two permissions, analyst and verifier, so the
person who writes a report is never the one who approves it. A verifier may
also write reports, but another verifier must verify and publish them.

| Action                                             | Analyst | Verifier | Investor | Investee |
| -------------------------------------------------- | ------- | -------- | -------- | -------- |
| Read transactions, reports, alerts and prices      | All     | All      | Its own  | Its own  |
| Create a transaction or change its terms           | Yes     | Yes      | No       | No       |
| Write and submit a report, add evidence            | Yes     | Yes      | No       | No       |
| Verify, send back or publish a report              | No      | Not own  | No       | No       |
| Raise a risk by hand, close it with a note         | No      | Yes      | No       | No       |
| Add or complete a recommendation                   | Yes     | Yes      | No       | No       |
| Record or reverse a repayment, close an investment | Yes     | Yes      | No       | No       |
| Record a price, refresh live prices                | Yes     | Yes      | No       | No       |
| Manage investees and investors, read activity      | Yes     | Yes      | No       | No       |
| See the break-even price                           | Yes     | Yes      | No       | Yes      |
| See who can read its records                       | No      | No       | No       | Yes      |

Taken from the `@Roles` on each route and the rules in
`packages/domain/src/report-workflow.ts`; "Its own" means an investor reads
only the transactions it invested in, and its own money in them.

Every API route declares the roles that may use it, or that it is public; a
route that declares neither is refused. Only `/api/health` and the API docs
at `/api/docs` are public; the docs show route shapes, never data. Prudent
sees every transaction, an investee sees its own, and an investor sees those it
has invested in, including closed investments, with its own outstanding
principal only. A record outside someone's view answers 404, exactly as if it
did not exist. Requests that change data are accepted only from `WEB_ORIGIN`.

Only Prudent records repayments, reversals, closings and recommendations.
Closing the last open investment completes the transaction in the same
database transaction: its open alerts are resolved, it is audited, and from
then on it takes no new reports, repayments, recommendations or changes to its
terms. The last investment cannot be closed while a report on it is
unfinished. Evidence is viewed through `/api/evidence/:id/view`, with the same
access check as download: an investor or investee sees only files on published
versions of its own transactions. Report history outside Prudent shows only
published facts, never a sent-back note or a round number. An
investor sees only its own repayments; the investee sees every repayment on its
transactions. Both read every recommendation on the alerts they can see.

Rules raise alerts for procurement behind plan, stock cover below 1.00, an
overdue milestone and today's price 10% or more below the projected selling
price (critical when it is also below the procurement price). Rule alerts
resolve by themselves; a risk raised by a verifier stays open until a verifier
closes it with a note, and both are audited. Risks are re-checked after every
price refresh, when the API starts and every hour, so an overdue milestone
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
commodity's limit is marked out of date: 60 days for soybeans, because the IMF
publishes about two weeks after a month ends, and 45 for the others. Each
person sees prices only for the commodities in their transactions. The tests answer every fetch
from saved responses in `packages/market-data/test/fixtures` and never call
the live services.

## Tests

| Kind        | Name                          | Needs      | Command         |
| ----------- | ----------------------------- | ---------- | --------------- |
| Unit        | `name.spec.ts`                | Nothing    | `pnpm test`     |
| Integration | `name.int-spec.ts`            | PostgreSQL | `pnpm test:int` |
| Browser     | `apps/e2e/tests/name.spec.ts` | Both apps  | `pnpm test:e2e` |

The API's tests are in `apps/api/test` and run against the compiled
`dist`, because typia's validators are written in at build time.

`pnpm test:e2e` builds the API, rebuilds a database called `prudent_e2e` with
the demo data, starts the API on port 3301 and a production build of the web
app on 3300, signs each demo person in once, and runs five files on one
worker:

| File                    | Checks                                                                                   |
| ----------------------- | ---------------------------------------------------------------------------------------- |
| `deal-flow.spec.ts`     | The brief's eight steps across the three portals, in order                               |
| `access.spec.ts`        | Signed-out visitors, each role's portal, another investor's deal, a shared browser       |
| `report-review.spec.ts` | An author cannot verify their own report; an amendment leaves the published one readable |
| `risks.spec.ts`         | Only a verifier raises a risk by hand                                                    |
| `layout.spec.ts`        | Pages do not move while loading, on phone and desktop                                    |

Each file also passes alone, for example `pnpm --filter @prudent/e2e exec
playwright test tests/access.spec.ts`. The first run needs `pnpm --filter
@prudent/e2e exec playwright install chromium`.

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

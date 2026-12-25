# Prudent Monitoring: technical overview

Prudent Monitoring lets Prudent record investor-financed transactions for
investees, publish verified monitoring reports, raise risk alerts by rule, and
show each investor and investee only what concerns them, with live market
prices beside the figures.

## Stack and architecture

| Part           | Choice                                                                                 |
| -------------- | -------------------------------------------------------------------------------------- |
| Workspace      | pnpm and Turborepo, TypeScript strict throughout                                       |
| API            | NestJS 11 with Nestia: typed routes, typia validation at the edge                      |
| Database       | PostgreSQL 18, Drizzle ORM, migrations written and reviewed as SQL                     |
| Sign-in        | Better Auth 1.7.32, cookie sessions                                                    |
| Web            | Next.js 16 App Router, TanStack Query, Tailwind 4, Base UI, Recharts                   |
| Shared code    | `packages/domain` (business rules), `db`, `ui`, `api-client`, `market-data`, `storage` |
| Tests          | Vitest (unit, database, API integration), Playwright (end to end)                      |
| Hosting (plan) | API on Railway, web on Vercel; see `docs/deployment.md`                                |

The business rules live in `packages/domain` as pure functions with no
framework: exposure, stock cover, procurement shortfall, milestone state,
report permissions, risk breaches, price conversion. The API's controllers
handle HTTP, services coordinate and repositories query; the web app imports
the same domain functions for parsing typed amounts. The API client is
generated from the controllers and committed, and CI fails if it drifts.

The web app reaches the API on its own origin through a rewrite, so the
session cookie is first-party. Server components check the session before a
portal renders; the API still checks every request.

Three records hold the main choices:
[money as whole numbers](decisions/0001-money-as-whole-numbers.md),
[report versions and verification](decisions/0002-report-versions-and-verification.md)
and [access control](decisions/0003-access-control.md).

## External data

- **Soybeans: IMF Primary Commodity Prices**, series `G001.PSOYB.USD.M`,
  monthly, US dollars per tonne, no key. The price is dated at month end.
- **Naira rate: ExchangeRate-API's open endpoint** (open.er-api.com), daily,
  shown with the "Rates By Exchange Rate API" link its terms ask for.
- Both are fetched in the background when the API starts and checked hourly,
  fetching anything over 24 hours old, with a 10-second timeout and full
  validation of the answer. A failure is logged and the last price stays.
  A Postgres advisory lock lets one API instance refresh at a time, and a new
  price or rate re-evaluates the affected risks.
- The source's figure and the rate are stored as given, and converted to kobo
  when read. Every price shows its origin (Live feed, Recorded or Simulated),
  source, date and age, and is marked out of date past its commodity's limit
  (60 days for soybeans, because the IMF publishes about two weeks after a
  month ends).
- **Sesame and lithium are simulated** in the demo and can be recorded by
  Prudent by hand. No free public sesame feed was found. The IMF does publish
  a lithium price, but for 99% pure metal, not the ore in Meridian's deal, so
  using it would make stock cover badly wrong.
- Market figures on each transaction: estimated margin against the
  procurement price, and for Prudent the break-even price and the room above
  it. Stock cover (unsold stock at market price against what is owed) raises
  a low-cover alert by rule.

## AI tools and how they helped

AI drafted most of the code. Sasu set the direction, reviewed the work and
approved every decision; the build log records who proposed each choice and
who decided it.

- **Claude (a planning chat)** turned the brief into phase prompts, checked
  package versions and the terms of the price sources, and reviewed each
  phase.
- **Claude Code** wrote the code, tests and documents phase by phase from
  those prompts. Before each phase it listed the open questions with options
  and a recommendation, and built only after Sasu answered. It checked its own
  work by running the full checks, driving a headless browser through every
  page as each role at phone and desktop widths, and reading library source
  rather than relying on memory. Examples from the log: it found that typia's
  default validation let extra fields through and switched to strict mode; it
  read Better Auth's source to replace a path filter that matched exact
  strings; its own tests caught a CHECK that passes on NULL and a Lagos date
  bug just after midnight.
- AI also made mistakes that review caught, such as asking about prices that
  already existed in the schema, and running a stale API during Sasu's live
  test. Both are in the log.

## Hours

**[Gap for Sasu: actual working hours, from the build log's Hours table,
confirmed by Sasu.]**

## Key decisions and trade-offs

- **Whole numbers for money**, with BigInt products: exact, at the cost of
  converting at every edge.
- **Rules in the database as well as the code**: append-only ledgers,
  frozen submitted reports, one published version per report, reversals that
  must match. A bad write from any code path is refused; a rule then lives in
  SQL a TypeScript reader must look for.
- **Four eyes with reasons**: one function decides who may act and why not,
  used by the API and shown on screen.
- **Deny-by-default access with one scope**, and 404 for anything out of
  view.
- **Demo data through the real services**, so every figure, alert and audit
  line comes from the rules, not from inserted numbers.
- **Prices converted when read**: the stored figure is always the source's
  own, at the cost of showing an old month's dollar price at today's rate
  (the page names the rate and date).
- **A small shared UI kit** on Base UI with our tokens: one modal that becomes
  a bottom sheet on phones, one select, one date picker, one paged table, one
  chart.

## Known limitations

- Not deployed yet; the deployment steps follow the providers' documents but
  have not been run. The S3 driver for evidence has not run against real R2.
- The IMF lags a month, so the soybean price is usually 25 to 60 days old.
- Refresh failures appear only in the API log, not on a page.
- The hourly risk check runs inside the API; if it is down, the check waits.
- The portfolio route reads each transaction in turn: fine for tens, slow for
  thousands.
- Recommendations can be completed but not edited or deleted; a recorded price
  cannot be edited, only followed by a newer one.
- The sign-in limit is kept in memory per instance, and the client address
  header must be confirmed against the hosts.
- IMF data may not be reused commercially without permission.

## What production would need

- A licensed or permitted price feed per commodity, and a page showing failed
  fetches.
- A shared store for rate limits, a job runner for the hourly checks, and
  monitoring and alerting on the API.
- Account management (invitations, password reset, multi-factor sign-in) and
  an admin view of roles.
- Backups and a restore drill, migration review in CI, and preview
  environments.
- Notifications by email for alerts and recommendations.
- Paging and summary queries for large portfolios, and load tests.
- An external security review and an accessibility audit.

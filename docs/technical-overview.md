# Prudent Monitoring: technical overview

I built Prudent Monitoring so Prudent can record investor-financed
transactions for its investees, publish verified monitoring reports, raise
risk alerts by rule, and show each investor and investee only what concerns
them, with live market prices beside the figures.

## Live

| What         | Address                                                          |
| ------------ | ---------------------------------------------------------------- |
| Web app      | https://prudent-monitoring-sasu.vercel.app                       |
| API docs     | https://prudent-monitoring-sasu.vercel.app/api/docs              |
| OpenAPI JSON | https://prudent-monitoring-sasu.vercel.app/api/docs/openapi.json |
| API (direct) | https://prudent-monitoring-production.up.railway.app             |

Open the docs on the web app's address: only there does "Try it out" carry
the session cookie. The API answers on Railway too, but there a browser has no
session and changes are refused for coming from the wrong Origin.

Checked on the live site on 25 and 26 December 2026, through the Vercel
address and as each role: the health route answers through Railway and
through the rewrite; a signed-out request gets 401, marked private and not
cached by Vercel; a sign-in from another origin gets 403; each person sees only
their own deals; session cookies are Secure; evidence downloads as a PDF from
R2 for a signed-in person and gets 401 for anyone else; the 11th wrong sign-in
in a minute gets 429, while a phone on another network keeps its own limit.

## Stack and architecture

| Part        | Choice                                                                                 |
| ----------- | -------------------------------------------------------------------------------------- |
| Workspace   | pnpm and Turborepo, TypeScript strict throughout                                       |
| API         | NestJS 11 with Nestia: typed routes, typia validation at the edge                      |
| Database    | PostgreSQL 18, Drizzle ORM, migrations written and reviewed as SQL                     |
| Sign-in     | Better Auth 1.7.32, cookie sessions                                                    |
| Web         | Next.js 16 App Router, TanStack Query, Tailwind 4, Base UI, Recharts                   |
| Shared code | `packages/domain` (business rules), `db`, `ui`, `api-client`, `market-data`, `storage` |
| Tests       | Vitest (unit and PostgreSQL integration), Playwright (browser, five files)             |
| Hosting     | API and PostgreSQL on Railway, web on Vercel, evidence in Cloudflare R2                |

I kept the business rules in `packages/domain` as pure functions with no
framework: exposure, stock cover, procurement shortfall, milestone state,
report permissions, risk breaches, price conversion. The API's controllers
handle HTTP, services coordinate and repositories query; the web app imports
the same domain functions for parsing typed amounts. The API client is
generated from the controllers and committed, and CI fails if it drifts.

The web app reaches the API on its own origin through a rewrite, so the
session cookie is first-party. Server components check the session before a
portal renders; the API still checks every request.

Three short records explain the main choices:
[money as whole numbers](decisions/0001-money-as-whole-numbers.md),
[report versions and verification](decisions/0002-report-versions-and-verification.md)
and [access control](decisions/0003-access-control.md).

## Roles and actions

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
  Prudent by hand. I found no free public sesame feed. The IMF does publish
  a lithium price, but for 99% pure metal, not the product in Meridian's
  deal, so using it would make stock cover badly wrong.
- Market figures on each transaction: estimated margin against the
  procurement price, and for Prudent the break-even price and the room above
  it. Stock cover (unsold stock at market price against what is owed) raises
  a low-cover alert by rule.

## Tests

| Kind        | Name                          | Needs      | Count | Run with        |
| ----------- | ----------------------------- | ---------- | ----- | --------------- |
| Unit        | `name.spec.ts`                | Nothing    | 244   | `pnpm test`     |
| Integration | `name.int-spec.ts`            | PostgreSQL | 136   | `pnpm test:int` |
| Browser     | `apps/e2e/tests/name.spec.ts` | Both apps  | 9     | `pnpm test:e2e` |

Unit tests cover the business rules in `packages/domain` and the API's
edges: configuration, the Origin check, the error filter, field messages,
the access guard and the per-person limits. Integration tests run the real
API against a database rebuilt for the run. The browser tests are split by
concern (the brief's eight steps, access, report review, risks, layout), each
runnable alone, and sign each demo person in once per run so they stay under
the sign-in limit. CI runs all three on every push.

The API's tests sit in `apps/api/test`, not beside each module as Nest
generates them. They import the compiled `dist`, because typia's validators
are written into the code at build time and Vitest does not apply that step;
a test beside the source would check code that never runs. Each spec is named
after the file it tests, and the build never contains a test.

## AI tools and how they helped

AI proposed most of the options and wrote most of the code. I set the
direction, answered its questions, tested the app, and approved its choices,
some of them after they were built.

- **Claude, in a planning chat**: I used it to turn the brief into a prompt
  for each phase, to check package versions and the terms of the price
  sources, and to review each phase before I merged it.
- **Claude Code** wrote the code, tests and documents from those prompts. It
  usually listed open questions with options and a recommendation; I answered
  them, sometimes before the work and sometimes after seeing it built. It
  checked its own work by running the full test suite, driving a headless
  browser through every page as each role at phone and desktop widths, and
  reading library source instead of relying on memory. In that way it found
  that typia's default validation let extra fields through, that a Better
  Auth path filter matched exact strings only, that a CHECK constraint passed
  on NULL, and a Lagos date bug just after midnight.
- **My own testing** found what the checks did not: pages failing while an
  old API build was still running, and design details I asked it to change, such as
  the notification style, the live-price badge and the alert cards. I also
  tried evidence uploads and downloads against Cloudflare R2 myself.

## Hours

**[Gap: my working hours.]**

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
- **A small shared UI kit** on Base UI with my design tokens: one modal that becomes
  a bottom sheet on phones, one select, one date picker, one paged table, and
  one set of chart components whose titles are questions and which always
  carry a table of the same figures.
- **Manual risks in the alerts table**, with kind `manual`, so every list,
  count and recommendation works for them unchanged. A rule never resolves
  one; only a verifier closes it, with a note, and the database refuses a
  closing without one.
- **Profit and price figures in `packages/domain`**, labelled as estimates
  before transport, storage and other costs. Where an input is missing the
  API returns the reason, never a zero.

## Security

What protects the API:

- Every route declares the roles that may use it or that it is public, and a
  global guard refuses any route that declares neither. A record outside
  someone's view answers 404, as if it did not exist.
- The session is an HttpOnly, SameSite=Lax cookie, Secure over https, read
  from the database on every request, so signing out takes effect at once.
- Requests that change data are accepted only with the web app's Origin.
  CORS is not enabled: the browser only uses the web app's own address, so
  no other site can read a reply.
- Sign-in is limited to 10 attempts a minute per visitor address. Evidence
  uploads (30 a minute) and price refreshes (5 a minute) are limited per
  signed-in person, so an office sharing one address is not punished.
- Inputs are validated at the edge by typia; every error leaves in one shape
  with a sentence a person can act on, and a 500 never carries SQL or a stack.
- helmet's default headers, including its content security policy, apply to
  every reply, and every reply is marked private and not to be stored.
- The API's database pool waits at most 10 seconds to connect, 15 seconds per
  statement and 30 seconds idle inside a transaction. Migrations, the seed and
  the demo reset have no statement limit. A dropped idle connection is logged,
  not fatal.
- `/api/health` asks the database `select 1` and answers 503 if it gets no
  reply within 2 seconds, so Railway does not send traffic to a deploy that
  cannot reach it.
- The API docs at `/api/docs` are public on purpose: they show route shapes,
  never data. Sign-in and sign-out are described there by hand, because Better
  Auth serves them outside Nest, and "Try it out" runs as whoever signed in.
  The docs never hold a password.

Known limits:

- Request limits are counted in memory, so they are per instance and reset
  on restart. More than one API instance would need a shared store such as
  Redis.
- Someone calling the Railway address directly, not through Vercel, can set
  `x-vercel-forwarded-for` and get a fresh sign-in limit for each value.
- Error bodies are described once, as `ErrorBody` in the docs, not per
  route: Nestia documents an error body only with a decorator on every route.

## Known limitations

- The IMF lags a month, so the soybean price is usually 25 to 60 days old.
- Refresh failures appear only in the API log, not on a page.
- The hourly risk check runs inside the API; if it is down, the check waits.
- The portfolio route reads each transaction in turn: fine for tens, slow for
  thousands.
- Recommendations can be completed but not edited or deleted; a recorded price
  cannot be edited, only followed by a newer one.
- The sign-in limit counts by the address in `x-vercel-forwarded-for`,
  because Railway's edge overwrites the usual `x-forwarded-for` and
  `x-real-ip` (see Security for what that allows).
- An investor sees stock cover but not the break-even price. Both are worked
  out on the whole deal's outstanding amount, which includes other
  investors' money, so break-even is shown only to Prudent and the investee.
  Cover stays visible, to two decimals, beside the unsold tonnes and the
  price, so a careful investor could estimate the deal's total outstanding
  from it.
- IMF data may not be reused commercially without permission.
- "Raise a risk" lists reports whose newest version is published. A report
  with an amendment in progress drops out of the list until it is published
  again, although its earlier published version would be accepted.
- The price-below-plan rule compares with the projected selling price fixed
  in the terms; it does not know when the stock will actually be sold.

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

# Prudent Monitoring: technical overview

Investors who finance trades in farm produce and minerals cannot see what
happens to their money between payments, and the records belong to the
businesses they fund. Prudent Monitoring lets Prudent record each transaction,
publish monitoring reports a second person has verified, raise alerts by rule
and show live market prices beside the figures. Prudent staff, investors and
investees each have their own portal and see only what concerns them. It is
live at https://prudent-monitoring-sasu.vercel.app.

## Architecture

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

| Part        | Choice                                                                                                  |
| ----------- | ------------------------------------------------------------------------------------------------------- |
| Workspace   | pnpm and Turborepo, TypeScript strict throughout                                                        |
| API         | NestJS 11 with Nestia: typed routes, typia validation at the edge                                       |
| Database    | PostgreSQL 18, Drizzle ORM, migrations written and reviewed as SQL; see the [data model](data-model.md) |
| Sign-in     | Better Auth 1.7.32, cookie sessions                                                                     |
| Web         | Next.js 16 App Router, TanStack Query, Tailwind 4, Base UI, Recharts                                    |
| Shared code | `packages/domain` (business rules), `db`, `ui`, `api-client`, `market-data`, `storage`                  |
| Tests       | Vitest (unit and PostgreSQL integration), Playwright (browser)                                          |

## Key decisions and trade-offs

- **Business rules in their own package.** Exposure, cover, shortfall, alerts and report permissions are pure functions in `packages/domain`, used by the API and the web app.
  Cost: every input is passed in by hand, and a reader looks in two places.
- **Whole kobo, compared exactly.** Money is whole kobo in `BigInt`; "at least 10%" is cross multiplication, never a rounded division. See [decision 1](decisions/0001-money-as-whole-numbers.md).
  Cost: converting at every edge, in and out.
- **Append-only ledgers, enforced by the database.** Triggers refuse any edit or delete of repayments, the audit trail and submitted reports, whatever code path tries.
  Cost: a rule lives in SQL that a TypeScript reader must know to look for, and a mistake is undone by a reversal row.
- **Four eyes on reports.** The author of a version can never verify or publish it. One function decides, and the page shows its reason. See [decision 2](decisions/0002-report-versions-and-verification.md).
  Cost: every report needs two people, and a send-back costs a round.
- **One access scope, applied in the query.** Each request gets one scope, turned into SQL in one place; anything outside it answers 404. See [decision 3](decisions/0003-access-control.md).
  Cost: a query written without the helper would bypass it, so review and access tests must catch it.
- **Railway, not serverless.** The API stays running, keeps its limits in memory, migrates before it starts and has a shell for the demo reset. See [decision 4](decisions/0004-hosting.md).
  Cost: two hosts to run, and the visitor's address crosses two edges.

## Frontend

- Three role portals built from one component set in `packages/ui`, following [the design system](design-system.md).
- Charts whose titles are questions ("Is procurement on track?"), each with a table of the same figures.
- Modals that become bottom sheets on phones, and tables that become two-line lists.
- Loading skeletons the size of the page, so nothing moves when figures arrive (tested at 390 and 1440px).
- Naira fields that add separators as you type and show the amount in words.
- Light and dark themes (D switches), and keyboard use: visible focus, table rows that are real links, and dialogs that return focus to where you were.

## Security

- Every route declares who may use it; a route that declares nothing is refused.
- One access scope per request, applied in SQL; another party's record answers 404.
- HttpOnly session cookies read from the database, so signing out is immediate.
- Changes are accepted only from the web app's Origin, and sign-in is limited to 10 a minute.
- Every input is validated at the edge, and every error leaves in one safe shape.

The full list, with known limits and their fixes, is in [docs/security.md](security.md).

## External data

- **Soybeans: IMF Primary Commodity Prices**, series `G001.PSOYB.USD.M`, monthly, US dollars per tonne, no key.
- **Naira rate: ExchangeRate-API's open endpoint**, daily, credited with the link its terms ask for.
- Both are fetched when the API starts and checked hourly, refetching anything over 24 hours old, with a 10-second timeout and full validation of the answer.
- A failed fetch is logged and the last price stays; with no price at all, each page says why. A price past its limit (60 days for soybeans, 45 for the others) is marked out of date.
- **Sesame and lithium are simulated**, and marked Simulated everywhere. I found no free public sesame feed, and the IMF lithium price is for 99% pure metal, not the product in Meridian's deal. Prudent can record a price for either by hand.

## Tests

| Kind        | Name                          | Needs      | Count |
| ----------- | ----------------------------- | ---------- | ----- |
| Unit        | `name.spec.ts`                | Nothing    | 244   |
| Integration | `name.int-spec.ts`            | PostgreSQL | 136   |
| Browser     | `apps/e2e/tests/name.spec.ts` | Both apps  | 9     |

Coverage follows risk: money, access, the report workflow and the alert rules are tested at the lowest level that can prove them, and each API unit spec was shown to fail on a deliberately broken copy of the code. The browser tests walk the brief's eight steps and the access rules a reviewer would try to break; CI runs all three kinds on every push. [docs/requirements.md](requirements.md) maps each requirement of the brief to its test.

## How I worked, and AI tools

I led this build as the engineer responsible for it. I set each phase's plan with Claude in a planning chat, which proposed many of the architecture and data-model choices; I approved or changed them, most before they were built. I set the standards the code had to meet: strict types, rules apart from the framework, access denied by default, and proof by test.

I used Claude in a planning chat to question the brief and check my plan, and Claude Code to implement to my specifications. It saved the most time on repetitive work: UI components, forms, controllers and test scaffolding. It worked under rules I set and usually asked before deciding; choices it made during a build were logged for my review. I reviewed every phase, sent work back, and tested the app myself, including evidence uploads to R2, the live sign-in limit from a phone, and pages that failed after the prices phase.

The interface direction is mine. I studied dashboards on Mobbin and Dribbble, then set the typeface, colour, density and card style in a design system that every screen follows.

Four of my corrections that changed the product:

- The first design pass was not clean enough: cards lost their borders and headings moved to lighter weights.
- Buttons did not show on white cards and colours did not match: secondary and destructive buttons and error states were redone.
- The interface needed to stand out: one blue accent, a new mark, and "Prudent Monitoring" as the product name.
- Alert cards had a coloured left border that looked generated: it went, and refresh results became a toast beside a pulsing live-price badge.

## Hours

About 18 hours of development over two and a half days. Counting planning, design research, testing and documents, about 28.

## Known limitations

1. Only soybeans have a live price. Sesame and lithium are simulated, the IMF figure is monthly and usually 25 to 60 days old, and IMF data may not be reused commercially without permission.
2. The API is built for one instance: request limits are counted in memory and the hourly risk check runs inside it.
3. Alerts and recommendations appear only in the app. Nobody is emailed.
4. There is no account management: accounts are seeded, with no invitations, password reset or multi-factor sign-in.
5. An investor sees stock cover but not the break-even price. Both use the whole deal's outstanding amount, so a careful investor could estimate it from cover.
6. Someone calling the Railway address directly can fake the header the sign-in limit counts by.
7. The portfolio route reads each transaction in turn: fine for tens, slow for thousands.
8. A transaction has a `cancelled` status in the database, but nothing in the app sets it, because the brief does not ask for cancelling.

## Next

1. Email alerts and a licensed price feed for every commodity.
2. Account management: invitations, password reset and multi-factor sign-in.
3. Redis for limits and a job queue, so the API can run as more than one instance.

How I would take it to production on AWS, and the [smaller gaps](production-roadmap.md#smaller-gaps), are in [docs/production-roadmap.md](production-roadmap.md).

AI comes after that, and none of it is built. AI drafts and explains, tested code
calculates and a person approves: see [docs/ai-roadmap.md](ai-roadmap.md).

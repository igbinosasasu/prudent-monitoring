# 3. Access control

Status: accepted, 24 Dec 2026

## Context

Investees own their records, Prudent collects and verifies them, and
investors see them because their contracts require it. An investor must see
only its own investments, an investee only its own business, and an investee
cannot cut off an investor while obligations remain.

## Decision

- Deny by default. A global guard refuses any route that declares neither
  `@Roles(...)` nor `@Public()`, and a test walks every controller method and
  fails on one that declares nothing. Only `/api/health`, sign-in and
  sign-out are public, besides the API docs page, which shows no data.
- One scope, one condition. The guard builds an `AccessScope` (who you are,
  which side, which organisation) once per request. `visibleTransactions`
  is the only place that turns it into SQL: Prudent sees all, an investee
  sees its own, an investor sees transactions where its organisation holds an
  investment. Repositories take the scope as their first argument.
- An investor's figures are summed from its own investment rows only, filtered
  in the query, so another investor's amount never leaves the database.
- A record outside someone's scope answers 404 with the same body as a record
  that does not exist, so ids cannot be probed.
- There is no revoke action. Access follows the investment; an investment
  closes only when nothing is outstanding, and the investor keeps its history
  after closing. The investee's Access page shows who can see its records and
  why.
- Sessions are Better Auth cookies on the web app's own origin, reached through
  a rewrite. Changes are accepted only with an `Origin` equal to `WEB_ORIGIN`.
  Sign-in is limited to 10 attempts a minute per client address. The web app
  clears its query cache at sign-out, at sign-in and on any 401, so the next
  person on a browser sees nothing of the last.

## Consequences

- A forgotten decorator closes a route instead of opening it.
- A query that bypasses the scope helper is still possible; review and the
  access tests must catch it.
- A confused user sees "not found" rather than "not allowed".

Tests: `route-rules.spec.ts` (route walk), `access.int-spec.ts` ("an investor
never receives another investor's name or amount"), and `access.spec.ts`
(Investor A gets "not found" for Investor B's transaction; the next person
signed in sees nothing of the last).

# Security

What protects Prudent Monitoring today, grouped by what it guards. Each point
names the test that proves it where one exists.

## Identity

- Sign-in is by email and password through Better Auth 1.7.32. Public sign-up
  is off, and no auth route can set a role or an organisation
  (`access.int-spec.ts`).
- The session is an HttpOnly, SameSite=Lax cookie, Secure over https. It is
  read from the database on every request, so signing out ends it on the
  server at once ("ends the session on the server at sign-out").
- The token in the sign-in reply signs no one in without the cookie's
  signature ("does not accept the bare token from the sign-in body").
- A wrong email and a wrong password get the same message, so accounts
  cannot be discovered.
- Sign-in is limited to 10 attempts a minute per visitor address. On the live
  site the 11th attempt got 429 while a phone on another network kept its own
  limit.
- Each sign-in is audited, never with the password.

## Access

- Deny by default: a global guard refuses any route that declares neither the
  roles that may use it nor that it is public. A test walks every route and
  fails on one that declares nothing (`route-rules.spec.ts`).
- One access scope per request, turned into SQL in one place
  (`visibleTransactions`). Prudent sees every transaction, an investee its
  own, an investor those it has invested in.
- An investor's figures are summed from its own investment rows in the query,
  so another investor's name or amount never leaves the database.
- A record outside someone's view answers 404, the same as one that does not
  exist, so ids cannot be probed.
- Four eyes: the person who wrote a report version can never verify or publish
  it. One function decides, and the API and the page both use it.
- An investee cannot change anything, and has no way to revoke an investor's
  access. See [the access decision](decisions/0003-access-control.md).

## Input

- Every request body and query is validated at the edge by typia in strict
  mode: a missing, wrong or extra field is refused with its name and a sentence
  a person can act on.
- JSON bodies over 100 KB answer 413.
- Evidence is at most 4 MB and is accepted only as PDF, JPEG, PNG or WebP,
  judged by its first bytes, not its name, so a text file renamed `.pdf` is
  refused.
- Every error leaves in one shape. A 500 never carries SQL, a stack or the
  original message.

## Data

- Money is whole kobo with exact `BigInt` arithmetic. See
  [money as whole numbers](decisions/0001-money-as-whole-numbers.md).
- Repayments and the audit trail are append-only, and a submitted report
  version cannot change: database triggers refuse an update or delete from any
  code path (`packages/db/test/constraints.int-spec.ts`).
- Evidence sits in a private Cloudflare R2 bucket with no public address. It is
  served only through the API, after the same access check as its report, and
  each file's SHA-256 is recorded.
- Every reply is marked private and not to be stored, so no shared cache keeps
  a copy. Vercel did not cache a signed-out reply on the live site.
- All data is fictional.

## Network

- The browser reaches the API on the web app's own address through a rewrite,
  so the session cookie is first-party.
- Requests that change data are accepted only with the web app's Origin.
  Anything else, including a missing Origin, gets 403.
- CORS is not enabled, so no other site can read a reply.
- helmet's default headers, including its content security policy, are on
  every reply.

## Operations

- The API refuses to start with a missing or weak setting, and names it
  without printing its value.
- The API's database pool waits at most 10 seconds to connect, 15 seconds per
  statement and 30 seconds idle inside a transaction.
- `/api/health` answers 503 when the database does not reply within 2
  seconds, so Railway does not send traffic to a deploy that cannot reach it.
- Evidence uploads (30 a minute) and price refreshes (5 a minute) are limited
  per signed-in person, so an office sharing one address is not punished.
- Every change is audited: who, what and when, visible on the Activity page.
- Secrets live only in Railway's variables. The demo reset refuses to run
  without `ALLOW_DEMO_RESET=true`.
- The API docs at `/api/docs` are public on purpose. They show route shapes,
  never data, and hold no password.

## Known limits, and the fix for each

| Limit                                                                                                                 | Fix                                                                                   |
| --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Request limits are counted in memory, per API instance, and reset on restart                                          | Keep them in Redis before running a second instance                                   |
| Someone calling the Railway address directly can set `x-vercel-forwarded-for` and get a fresh sign-in limit per value | Accept API traffic only from Vercel, with a shared secret header or a private network |
| No multi-factor sign-in, password reset or invitations                                                                | Account management with email verification and TOTP                                   |
| A failed sign-in is not audited                                                                                       | Record it, with the address, from Better Auth's hooks                                 |
| Refresh failures appear only in the API log                                                                           | Monitoring and alerting on the API, such as Sentry                                    |
| No external security review                                                                                           | A penetration test before real money depends on it                                    |

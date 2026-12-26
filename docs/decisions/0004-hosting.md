# 4. Railway for the API, not serverless

Status: accepted, 25 Dec 2026

## Context

The web app was already deployed on Vercel, and the API could have joined it
there as a serverless function, with PostgreSQL from a Vercel Marketplace
provider such as Neon. The other option was a long-running server on Railway,
with PostgreSQL beside it.

## Decision

The NestJS API, PostgreSQL and the demo reset run on Railway. Only the web app
runs on Vercel, and it forwards `/api/*` to the API, so the browser sees one
address. The reasons, each from the code:

- The sign-in limit is counted in memory (`apps/api/src/auth/auth.ts`). Each
  serverless copy would keep its own count and lose it when it stopped.
- Railway runs `db:migrate` before the new version starts, and keeps the old
  one serving if a migration fails. Vercel has no such step.
- The demo reset runs in a shell on the API service. Vercel has none.
- Evidence files may be 4 MB (`EVIDENCE_MAX_BYTES` in
  `packages/domain/src/evidence-files.ts`), close to the 4.5 MB a Vercel
  function accepts per request.
- Vercel has no database of its own, and NestJS would start cold on the first
  request after a quiet spell.

## Consequences

- Two hosts to set up instead of one; [the deployment guide](../deployment.md)
  gives them in order.
- The visitor's address crosses Vercel and then Railway's edge, which
  overwrites the usual headers. The sign-in limit counts by
  `x-vercel-forwarded-for` instead, proven on the live site; someone calling
  the Railway address directly can fake it.
- Moving to serverless later needs a shared store for limits such as Redis,
  migrations as a separate step, a protected way to run the reset, and uploads
  kept under 4.5 MB.

Proposed by Claude Code after Sasu asked whether the API could go on Vercel
too; decided by Sasu.

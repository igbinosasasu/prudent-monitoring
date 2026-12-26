# Engineering guide

pnpm and Turborepo workspace. `apps/api` is NestJS with Nestia on port 3001,
`apps/web` is Next.js on port 3000, shared code is in `packages/*` under
`@prudent/*`.

## Commands
`pnpm dev`, `build`, `lint`, `typecheck`, `test`, `test:int`, `test:e2e`,
`format`, `generate:api`, `db:generate`

## Code
- TypeScript strict. No `any`, unchecked casts or disabled lint rules.
- Business rules live in `packages/domain`, free of framework code.
- Controllers handle HTTP, services coordinate, repositories query.
- Names come from the business: `outstandingPrincipal`, not `calcValue`.
- Comments explain why, never what.
- Validate at the edge, throw Nest exceptions, never swallow errors.
- Nothing unused: files, packages, exports or placeholder text.
- Solve the problem fully with as few parts as it needs.
- Every screen follows `docs/design-system.md`.
- Tests: `name.spec.ts` needs no database, `name.int-spec.ts` needs PostgreSQL,
  and browser tests are `apps/e2e/tests/name.spec.ts`.
- Web data access uses per-feature `queryOptions` and hooks over the generated
  client.

## API client
- Import types used in route signatures by relative path.
- Response types are plain interfaces in their module, not database types.
- After changing a controller, run `pnpm generate:api` and commit the result.
- Start the API after wiring a module. A typecheck does not prove it boots.

## Git
- `main` is released. `development` is integration.
- Work on `feature/<name>`, `fix/<name>` or `docs/<name>` from `development`
  and merge back when lint, typecheck, build and test pass.
- Only `development` merges into `main`.
- Commits are small, imperative and under 72 characters.

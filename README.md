# Prudent Monitoring

Monitoring of investor-financed trades in agriculture, commodities and mining.
This is the foundation: a NestJS API and a Next.js web app in one pnpm and
Turborepo workspace. The web app reaches the API on its own origin through a
rewrite, and the home page shows the API's health.

## Layout

```text
apps/api              NestJS with Nestia, port 3001, every route under /api
apps/web              Next.js App Router, Tailwind, port 3000
packages/api-client   typed client generated from the API controllers
packages/ui           shared components and theme
packages/config       shared ESLint and TypeScript settings
docs/deployment.md    Railway and Vercel setup
```

## Setup from a fresh clone

Needs Node 24 (`.nvmrc`), pnpm 10.33.4 through Corepack, and Docker.

```bash
corepack enable
docker compose up -d
pnpm install
pnpm bootstrap
pnpm dev
```

`pnpm bootstrap` creates `.env` from `.env.example` if it does not exist.
Open http://localhost:3000.

## Commands

| Command             | What it does                                         |
| ------------------- | ---------------------------------------------------- |
| `pnpm dev`          | API and web in watch mode                            |
| `pnpm build`        | Builds every package                                 |
| `pnpm lint`         | ESLint. Any error fails                              |
| `pnpm typecheck`    | TypeScript across every package                      |
| `pnpm test`         | Unit tests                                           |
| `pnpm test:int`     | Integration tests against a running Nest application |
| `pnpm format`       | Formats with Prettier. CI runs `pnpm format:check`   |
| `pnpm generate:api` | Regenerates the client after a controller changes    |

The generated client is committed. CI regenerates it and fails if anything
differs, so a controller change and its client always land together.

# Deployment

The API runs on Railway and the web app on Vercel. Both deploy from `main`.
The web app forwards `/api/*` to the API, so the browser only ever talks to the
Vercel domain and session cookies stay first-party.

Neither host needs to start the API or generate code during a build. The
generated client is committed.

## Railway: API

Railway builds with Railpack. There is no `railway.json`; everything below is
set in the dashboard.

1. **New Project**, then **Deploy from GitHub repo**, and choose this repository.
2. **Settings, Source**: leave **Root Directory** empty. The workspace installs
   from the repository root. Set the branch to `main`.
3. **Settings, Build**: Custom Build Command
   `pnpm turbo build --filter=@prudent/api --filter=@prudent/db`.
   Turbo builds `packages/domain` first because `db` depends on it. The API
   runs compiled JavaScript, so these packages must be built, not only
   installed. Without a custom command, Railpack runs the root `build` script,
   which also builds the web app.
4. **Settings, Build**: Watch Paths, so web-only changes do not redeploy the API:
   ```text
   /apps/api/**
   /packages/domain/**
   /packages/db/**
   /packages/config/**
   /package.json
   /pnpm-lock.yaml
   /turbo.json
   ```
5. **Settings, Deploy**: Pre-deploy Command
   `pnpm --filter @prudent/db db:migrate`.
   It runs after the build and before the new API starts, using drizzle-orm's
   own migrator, so drizzle-kit is not needed on the server. If a migration
   fails, the deploy stops and the previous version keeps serving.
6. **Settings, Deploy**: Custom Start Command `pnpm --filter @prudent/api start`.
7. **Settings, Deploy**: Healthcheck Path `/api/health`.
8. **Variables**:

   | Name                    | Value                                                                      |
   | ----------------------- | -------------------------------------------------------------------------- |
   | `RAILPACK_NODE_VERSION` | `24`                                                                       |
   | `DATABASE_URL`          | `${{Postgres.DATABASE_URL}}`, from the PostgreSQL service                  |
   | `WEB_ORIGIN`            | The Vercel address, for example `https://prudent.vercel.app`, with no path |
   | `BETTER_AUTH_SECRET`    | 32 or more random characters: `openssl rand -base64 32`                    |
   | `CLIENT_IP_HEADER`      | `x-forwarded-for` (see below)                                              |
   | `SEED_PASSWORD`         | 12 or more characters, only while seeding (see step 10)                    |

   `WEB_ORIGIN` is the only origin allowed to change data, and the address
   Better Auth builds its cookie for. The browser reaches the API through the
   Vercel rewrite, so the session cookie belongs to the Vercel address and is
   Secure because that address is https.

   `CLIENT_IP_HEADER` names the header that holds the visitor's address, which
   the sign-in limit counts by. It is an open item: behind Vercel and Railway
   the first address in `x-forwarded-for` is the visitor's only if neither
   proxy passes on one the visitor sent. Confirm that before relying on the
   limit in production.

   Do not set `PORT`. Railway provides it and the API reads it. There is no
   `.env` file on Railway; the migrate script reads these variables directly
   and stops with the names of any that are missing, and so does the API.

9. **Settings, Networking**: Generate Domain. This address is `API_URL` for
   Vercel.
10. **Seed the people**, once, after the first deploy: in the API service's
    shell run `pnpm --filter @prudent/db db:seed` with `SEED_PASSWORD` set,
    then remove the variable. Running it again changes nothing that exists.

Add a PostgreSQL service to the project before the first deploy, so the
pre-deploy migration has a database to reach.

Railpack takes the pnpm version from `packageManager` in the root
`package.json`.

## Vercel: web

1. **Add New, Project**, and import this repository.
2. **Root Directory**: `apps/web`. Keep "Include files outside the root
   directory in the Build Step" on, so the workspace packages resolve.
3. Framework Preset **Next.js**. Leave the install command at its default and
   set the Build Command to `pnpm turbo build --filter=@prudent/web`. The web
   app imports `@prudent/domain`, which ships compiled JavaScript, so Turbo
   must build it before `next build` runs.
4. **Settings, Git**: Production Branch `main`.
5. **Settings, Environment Variables**, for Production and Preview:
   | Name      | Value                                                    |
   | --------- | -------------------------------------------------------- |
   | `API_URL` | The Railway domain with `https://` and no trailing slash |

Next resolves the rewrite during the build, so `API_URL` must be set before
deploying, and changing it needs a redeploy. A Vercel build without it stops
with an error that says so.

## Checking a deployment

Open `https://<vercel-domain>/api/health`. It must return `{"status":"ok"}`.
Then open the home page, sign in with a seeded account, reload the portal and
check you are still signed in, then sign out and check the portal sends you
back to sign-in.

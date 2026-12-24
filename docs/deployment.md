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
   `pnpm --filter @prudent/api build`.
   Without it, Railpack runs the root `build` script, which also builds the web
   app.
4. **Settings, Build**: Watch Paths, so web-only changes do not redeploy the API:
   ```text
   /apps/api/**
   /packages/config/**
   /package.json
   /pnpm-lock.yaml
   ```
5. **Settings, Deploy**: Custom Start Command `pnpm --filter @prudent/api start`.
6. **Settings, Deploy**: Healthcheck Path `/api/health`.
7. **Variables**:

   | Name                    | Value                                                            |
   | ----------------------- | ---------------------------------------------------------------- |
   | `RAILPACK_NODE_VERSION` | `24`                                                             |
   | `DATABASE_URL`          | `${{Postgres.DATABASE_URL}}`, once a PostgreSQL service is added |

   Do not set `PORT`. Railway provides it and the API reads it.

8. **Settings, Networking**: Generate Domain. This address is `API_URL` for
   Vercel.

Railpack takes the pnpm version from `packageManager` in the root
`package.json`.

## Vercel: web

1. **Add New, Project**, and import this repository.
2. **Root Directory**: `apps/web`. Keep "Include files outside the root
   directory in the Build Step" on, so the workspace packages resolve.
3. Framework Preset **Next.js**. Leave the install and build commands at their
   defaults.
4. **Settings, Git**: Production Branch `main`.
5. **Settings, Environment Variables**, for Production and Preview:
   | Name      | Value                                                    |
   | --------- | -------------------------------------------------------- |
   | `API_URL` | The Railway domain with `https://` and no trailing slash |

Next resolves the rewrite during the build, so `API_URL` must be set before
deploying, and changing it needs a redeploy. A Vercel build without it stops
with an error that says so.

## Checking a deployment

Open `https://<vercel-domain>/api/health`. It must return `{"status":"ok"}`,
and the home page must show the status as "Running".

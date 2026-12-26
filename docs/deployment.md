# Deployment

The web app runs on Vercel, the API and PostgreSQL on Railway, and evidence
files in Cloudflare R2. Vercel and Railway deploy from `main`. The web app
forwards `/api/*` to the API, so the browser only ever talks to the Vercel
domain and session cookies stay first-party.

Neither host needs to start the API or generate code during a build. The
generated client is committed. Both use Node 24, from `engines` in
`package.json` (`24.x`) and `.nvmrc`, the version everything is built and
tested on.

The order is: the web app on Vercel with a placeholder API address, which
gives the web address the API needs; then R2, PostgreSQL and the API on
Railway; then the real API address in Vercel and a redeploy.

## Vercel: web

1. **Add New, Project**, and import this repository. Project name
   `prudent-monitoring`.
2. **Root Directory**: `apps/web`. Keep "Include files outside the root
   directory in the Build Step" on, so the workspace packages resolve.
3. Framework Preset **Next.js**. Leave the install command and output at their
   defaults. Turn on the override for **Build Command** and set it to
   `cd ../.. && pnpm turbo build --filter=@prudent/web`. The command runs in
   `apps/web`, so it moves to the workspace root first; the web app imports
   `@prudent/domain`, which ships compiled JavaScript, so Turbo must build it
   before `next build` runs.
4. **Environment Variables**, for Production and Preview:

   | Name                           | Value, and where it comes from                                                                     |
   | ------------------------------ | -------------------------------------------------------------------------------------------------- |
   | `API_URL`                      | First `https://api-not-connected.invalid`; later the Railway domain, `https://`, no trailing slash |
   | `ENABLE_EXPERIMENTAL_COREPACK` | `1`, so Vercel installs the pnpm version pinned in `packageManager`                                |

   No secret goes into Vercel.

5. **Deploy**. The build ends with Ready, and its log names Node 24. Until the
   API exists the site shows an error page; that is expected. A Vercel login
   page is not: turn off Deployment Protection for production, or reviewers
   are locked out.
6. **Settings, Git**: Production Branch `main`.

Next resolves the rewrite during the build, so a change to `API_URL` needs a
redeploy. A Vercel build with no `API_URL` at all stops with an error that says
so; the placeholder address ends in `.invalid`, a name that can never resolve,
so nothing is sent anywhere while it is in place.

## Cloudflare R2: evidence

1. **R2, Create bucket**: `prudent-evidence`. Leave public access off and do
   not connect a public domain or the `r2.dev` address: evidence is served only
   through the API, which checks who may see it.
2. **R2, Manage API tokens, Create API token**: permission **Object Read &
   Write**, limited to `prudent-evidence`. Copy the access key ID and secret
   into the Railway variables below; the secret is shown once.
3. The account ID for `STORAGE_ENDPOINT` is on the R2 overview page.

## Railway: PostgreSQL and API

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
   /packages/storage/**
   /packages/market-data/**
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
8. **Variables**, each with where its value comes from:

   | Name                        | Value, and where it comes from                                                 |
   | --------------------------- | ------------------------------------------------------------------------------ |
   | `RAILPACK_NODE_VERSION`     | `24`, matching `.nvmrc`                                                        |
   | `DATABASE_URL`              | `${{Postgres.DATABASE_URL}}`, a reference to the PostgreSQL service's variable |
   | `WEB_ORIGIN`                | The Vercel production address, such as `https://prudent.vercel.app`, no path   |
   | `BETTER_AUTH_SECRET`        | New random value you generate: `openssl rand -base64 32`                       |
   | `CLIENT_IP_HEADER`          | `x-vercel-forwarded-for` (see below)                                           |
   | `STORAGE_DRIVER`            | `s3`; R2 speaks the S3 protocol                                                |
   | `STORAGE_ENDPOINT`          | `https://<account-id>.r2.cloudflarestorage.com`, account ID from Cloudflare R2 |
   | `STORAGE_BUCKET`            | `prudent-evidence`, the bucket you create in R2                                |
   | `STORAGE_REGION`            | `auto`, as R2 requires                                                         |
   | `STORAGE_ACCESS_KEY_ID`     | From the R2 API token you create (see "Cloudflare R2: evidence")               |
   | `STORAGE_SECRET_ACCESS_KEY` | From the same token; Cloudflare shows it once                                  |
   | `SEED_PASSWORD`             | Only while resetting the demo: a new value of 12 or more characters (step 10)  |
   | `ALLOW_DEMO_RESET`          | Only while resetting the demo: `true` (step 10)                                |

   Never reuse a value from an `.env.example` file: those are public.

   `WEB_ORIGIN` is the only origin allowed to change data, and the address
   Better Auth builds its cookie for. The browser reaches the API through the
   Vercel rewrite, so the session cookie belongs to the Vercel address and is
   Secure because that address is https.

   `CLIENT_IP_HEADER` names the header that holds the visitor's address, which
   the sign-in limit (10 a minute per address) counts by. If it is missing,
   Better Auth falls back to one limit shared by every visitor. Vercel
   documents `x-real-ip` and `x-forwarded-for` as carrying the visitor's
   address to an external rewrite, but Railway's edge overwrites both with the
   address that connected to it, which is Vercel's. Vercel also sets
   `x-vercel-forwarded-for`, although it is not in Vercel's list of headers
   sent to external rewrites. On the live site it does arrive: the 11th
   attempt in a minute is refused, and a visitor on another network keeps
   their own limit.

   Known limitation: someone who calls the Railway address directly, not
   through Vercel, can send any `x-vercel-forwarded-for` they like and so get
   a fresh limit for each value.

   Do not set `PORT`. Railway provides it and the API reads it. `STORAGE_DIR`
   is only for the local driver. There is no `.env` file on Railway; the
   migrate script and the API read these variables directly and stop with the
   names of any that are missing.

9. **Settings, Networking**: Generate Domain. This address replaces the
   placeholder `API_URL` in Vercel (see "Connecting the web app to the API").
10. **Load the demo data**, once after the first deploy and again whenever the
    reviewer should start clean. `demo:reset` deletes every row, empties
    `evidence/` in the bucket, seeds the eight demo people and builds the
    brief's three transactions through the API's own services. Everyone signed
    in is signed out.
    1. Add `SEED_PASSWORD` and `ALLOW_DEMO_RESET=true` to the API service's
       variables and let it redeploy.
    2. With the Railway CLI, logged in and linked to the project, run
       `railway ssh` and choose the API service.
    3. In that shell run `pnpm --filter @prudent/api demo:reset`. It prints
       "Database rebuilt with demo data." when it is done.
    4. Remove both variables and let it redeploy. The demo password is the
       `SEED_PASSWORD` you chose; share it privately.

Add a PostgreSQL service to the project before the first deploy, so the
pre-deploy migration has a database to reach.

Railpack takes the pnpm version from `packageManager` in the root
`package.json`.

## Connecting the web app to the API

1. In Vercel, **Settings, Environment Variables**: replace `API_URL` with the
   Railway domain from step 9 above.
2. **Deployments**, the latest one, **Redeploy**, so the rewrite is rebuilt
   with the real address.
3. In Railway, make sure `WEB_ORIGIN` is the Vercel production address.

## Checking a deployment

Open `https://<vercel-domain>/api/health`. It must return `{"status":"ok"}`;
it answers 503 when the API cannot reach the database. Open
`https://<vercel-domain>/api/docs` and check it lists every route.
Then open the home page, sign in with a demo account, reload the portal and
check you are still signed in, then sign out and check the portal sends you
back to sign-in.

## What was checked on the live site

On 25 and 26 December 2026, through the Vercel address and as each role: the
health route answered through Railway and through the rewrite; a signed-out
request got 401, marked private and not cached by Vercel; a sign-in from
another origin got 403; each person saw only their own deals; session cookies
were Secure; evidence downloaded as a PDF from R2 for a signed-in person and
got 401 for anyone else; the 11th wrong sign-in in a minute got 429, while a
phone on another network kept its own limit.

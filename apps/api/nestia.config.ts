import type { INestiaConfig } from "@nestia/sdk";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./src/app.module";
import { configureApp } from "./src/app.setup";
import type { AppConfig } from "./src/config";

// Nestia builds the app only to read its routes. It never serves a request or
// queries the database, so it gets fixed settings instead of the real .env,
// and generating the client works with no .env and no database.
const routeDiscovery: AppConfig = {
  databaseUrl: "postgres://route-discovery.invalid/none",
  databaseLimits: null,
  betterAuthSecret: "route-discovery-only-never-signs-anything",
  webOrigin: "http://localhost:3000",
  port: 3001,
  clientIpHeader: "x-forwarded-for",
  storage: { driver: "local", directory: "route-discovery-never-writes" },
  riskCheckIntervalMs: null,
  marketRefreshIntervalMs: null,
};

const config: INestiaConfig = {
  input: async () =>
    configureApp(
      await NestFactory.create(AppModule.forRoot(routeDiscovery), {
        logger: false,
      }),
    ),
  output: "../../packages/api-client/src/generated",
  swagger: {
    output: "./swagger.json",
    // Relative, so "Try it out" calls whichever address served the page.
    servers: [{ url: "/" }],
    info: {
      title: "Prudent Monitoring API",
      description: [
        "The API behind the Prudent Monitoring web app: transactions, field reports, repayments, risks, market prices and portfolios, for Prudent staff, investors and investees.",
        "",
        "## Try it",
        "",
        "1. Open this page on the web app's address, the first server listed below, at `/api/docs`.",
        "2. Run **Sign in** (`POST /api/auth/sign-in/email`) with a demo account's email and password. The reply sets the session cookie.",
        "3. Try any route. Your browser sends the cookie with each request, so routes answer as that person.",
        "",
        "The **Authorize** button is not needed: a page cannot set a cookie by hand, so signing in is the only way in. Routes that change data also need the web app's Origin, which the browser sends from that address.",
        "",
        "## Errors",
        "",
        'Every error has the same shape, `ErrorBody`: `{ "statusCode": 404, "error": "Not Found", "message": "A sentence a person can act on." }`, with `fields` (a list of `{ path, message }`) when some fields need correcting. 401 means sign in first, 403 means your role cannot do this or the request did not come from the web app, 404 means the record does not exist or is not yours to see, and 429 means too many requests in a minute. Sign-in alone answers in the shape Better Auth uses, `{ message, code }`.',
      ].join("\n"),
      contact: {
        name: "Igbinosa Sasu",
        url: "https://github.com/igbinosasasu/prudent-monitoring",
      },
      license: { name: "Proprietary, all rights reserved" },
    },
    security: {
      // The name Better Auth gives the session cookie over https.
      cookie: {
        type: "apiKey",
        in: "cookie",
        name: "__Secure-better-auth.session_token",
      },
    },
    tags: [
      {
        name: "Transactions",
        description: "Deals, their investors and past deals.",
      },
      {
        name: "Reports",
        description: "Field reports, their review and evidence.",
      },
      {
        name: "Repayments",
        description: "Repayments, reversals and closing an investment.",
      },
      {
        name: "Risks",
        description: "Alerts, raised risks and recommendations.",
      },
      { name: "Market", description: "Commodities and their prices." },
      {
        name: "Portfolio",
        description: "Portfolio figures, activity and who can see what.",
      },
      { name: "Organisations", description: "Investors and investees." },
      { name: "Account", description: "The signed-in person." },
      {
        name: "Health",
        description: "Whether the API and its database are up.",
      },
    ],
  },
};

export default config;

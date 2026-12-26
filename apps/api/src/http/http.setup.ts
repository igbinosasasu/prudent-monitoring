import type { NestExpressApplication } from "@nestjs/platform-express";
import { toNodeHandler } from "better-auth/node";
import type { RequestHandler } from "express";
import helmet from "helmet";
import { requireWebOrigin } from "../access/origin-check";
import { AUTH_BASE_PATH, SERVED_AUTH_PATHS, type Auth } from "../auth/auth";
import { configureApp } from "../app.setup";
import type { AppConfig } from "../config";
import { serveApiDocs } from "./api-docs";

// JSON bodies are small forms. Evidence files are multipart, read by the
// upload route with its own size limit, so this limit never applies to them.
const JSON_BODY_LIMIT = "100kb";

const noStore: RequestHandler = (_request, response, next) => {
  response.setHeader("Cache-Control", "private, no-store");
  next();
};

/** Everything between the network and the routes, in the order it runs. */
export function configureHttp(
  app: NestExpressApplication,
  config: AppConfig,
  auth: Auth,
): NestExpressApplication {
  // Every reply is private to the person who asked. Vercel can cache what an
  // API behind its rewrite marks cacheable, so one stray header could serve
  // one person's figures to another; this rules it out for every route,
  // errors and sign-in included. A route may only make it stricter.
  app.use(noStore);
  app.use(helmet());
  // CORS is not enabled on purpose. The browser reaches the API only through
  // the web app's own address, so no other site ever needs to read a reply,
  // and without the headers the browser lets none do so.
  app.use(requireWebOrigin(config.webOrigin));
  // Only the auth endpoints in use are mounted, so any other Better Auth path,
  // including one a future version adds, falls through to the API's 404.
  // Mounted before the JSON parser, because Better Auth reads the raw body.
  const authHandler = toNodeHandler(auth);
  const server = app.getHttpAdapter().getInstance();
  for (const path of SERVED_AUTH_PATHS) {
    server.post(`${AUTH_BASE_PATH}${path}`, authHandler);
  }
  app.useBodyParser("json", { limit: JSON_BODY_LIMIT });
  serveApiDocs(app, config.webOrigin);
  return configureApp(app);
}

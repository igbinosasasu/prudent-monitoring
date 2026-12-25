import type { NestExpressApplication } from "@nestjs/platform-express";
import { toNodeHandler } from "better-auth/node";
import helmet from "helmet";
import { requireWebOrigin } from "../access/origin-check";
import { AUTH_BASE_PATH, SERVED_AUTH_PATHS, type Auth } from "../auth/auth";
import { configureApp } from "../app.setup";
import type { AppConfig } from "../config";

// JSON bodies are small forms. Evidence files are multipart, read by the
// upload route with its own size limit, so this limit never applies to them.
const JSON_BODY_LIMIT = "100kb";

/** Everything between the network and the routes, in the order it runs. */
export function configureHttp(
  app: NestExpressApplication,
  config: AppConfig,
  auth: Auth,
): NestExpressApplication {
  app.use(helmet());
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
  return configureApp(app);
}

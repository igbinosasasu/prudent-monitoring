import type { INestApplication } from "@nestjs/common";

export const apiGlobalPrefix = "api";

// main.ts and nestia.config.ts both run this, so the paths Nest serves and the
// paths baked into the generated client can never drift apart.
export function configureApp<T extends INestApplication>(app: T): T {
  app.setGlobalPrefix(apiGlobalPrefix);
  return app;
}

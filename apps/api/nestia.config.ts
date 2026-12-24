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
  },
};

export default config;

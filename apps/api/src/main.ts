import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { AppModule } from "./app.module";
import type { Auth } from "./auth/auth";
import { loadConfig } from "./config";
import { configureHttp } from "./http/http.setup";
import { AUTH } from "./tokens";

async function bootstrap(): Promise<void> {
  const config = loadConfig();
  const app = await NestFactory.create<NestExpressApplication>(
    AppModule.forRoot(config),
    // The JSON parser is added in configureHttp, after the auth handler.
    { bodyParser: false },
  );
  configureHttp(app, config, app.get<Auth>(AUTH));
  app.enableShutdownHooks();
  await app.listen(config.port);
}

bootstrap().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

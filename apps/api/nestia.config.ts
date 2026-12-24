import type { INestiaConfig } from "@nestia/sdk";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./src/app.module";
import { configureApp } from "./src/app.setup";

const config: INestiaConfig = {
  input: async () =>
    configureApp(await NestFactory.create(AppModule, { logger: false })),
  output: "../../packages/api-client/src/generated",
  swagger: {
    output: "./swagger.json",
  },
};

export default config;

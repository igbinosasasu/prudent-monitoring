import { NestFactory } from "@nestjs/core";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { testDatabaseUrl } from "@prudent/db/testing";
import request from "supertest";
import type { App } from "supertest/types";
import { AppModule } from "../dist/app.module.js";
import type { Auth } from "../dist/auth/auth.js";
import { API_CONNECTION_LIMITS, type AppConfig } from "../dist/config.js";
import { configureHttp } from "../dist/http/http.setup.js";
import { AUTH } from "../dist/tokens.js";

export const TEST_PASSWORD = "test-password-for-prudent";
export const WEB_ORIGIN = "http://localhost:3000";
export const TEST_STORAGE_DIR = join(tmpdir(), "prudent-test-evidence");

export function testConfig(): AppConfig {
  return {
    databaseUrl: testDatabaseUrl(),
    databaseLimits: API_CONNECTION_LIMITS,
    betterAuthSecret: "test-secret-that-is-at-least-32-characters",
    webOrigin: WEB_ORIGIN,
    port: 0,
    clientIpHeader: "x-forwarded-for",
    storage: { driver: "local", directory: TEST_STORAGE_DIR },
    // Tests run the risk check themselves, when they choose.
    riskCheckIntervalMs: null,
    // Tests refresh prices themselves, against saved answers.
    marketRefreshIntervalMs: null,
  };
}

/** The real app from dist, set up exactly as main.ts does. */
export async function startTestApp(
  config: AppConfig = testConfig(),
): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(
    AppModule.forRoot(config),
    { bodyParser: false, logger: false },
  );
  configureHttp(app, config, app.get<Auth>(AUTH));
  await app.init();
  return app;
}

let nextAddress = 1;

// Sign-in is rate limited per address, so every test sign-in comes from its
// own documentation address (RFC 5737) and no test eats another's attempts.
export function uniqueAddress(): string {
  const address = `198.51.100.${nextAddress}`;
  nextAddress += 1;
  return address;
}

export async function signIn(server: App, email: string): Promise<string> {
  const response = await request(server)
    .post("/api/auth/sign-in/email")
    .set("origin", WEB_ORIGIN)
    .set("x-forwarded-for", uniqueAddress())
    .send({ email, password: TEST_PASSWORD });
  if (response.status !== 200) {
    throw new Error(`Sign-in as ${email} failed with ${response.status}`);
  }
  const cookie = response.headers["set-cookie"]?.[0];
  if (!cookie) throw new Error(`Sign-in as ${email} set no cookie`);
  return cookie.split(";")[0] ?? "";
}

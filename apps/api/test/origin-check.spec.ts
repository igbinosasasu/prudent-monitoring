import { All, Controller, HttpCode, Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import request from "supertest";
import type { App } from "supertest/types";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { requireWebOrigin } from "../dist/access/origin-check.js";

const WEB_ORIGIN = "https://app.example.com";

// A route that accepts anything, so the only thing that can refuse a request
// is the check in front of it, mounted as http.setup.ts mounts it.
@Controller()
class AnythingController {
  @All("anything")
  @HttpCode(204)
  accept(): void {}
}

@Module({ controllers: [AnythingController] })
class ProbeModule {}

let app: NestExpressApplication;
let server: App;

beforeAll(async () => {
  app = await NestFactory.create<NestExpressApplication>(ProbeModule, {
    logger: false,
  });
  app.use(requireWebOrigin(WEB_ORIGIN));
  await app.init();
  server = app.getHttpServer();
});

afterAll(() => app.close());

const REFUSED = {
  statusCode: 403,
  error: "Forbidden",
  message: "Changes are accepted only from the Prudent web app.",
};

describe("origin check", () => {
  it.each(["get", "head", "options"] as const)(
    "lets a %s through with no Origin",
    async (method) => {
      expect((await request(server)[method]("/anything")).status).toBe(204);
    },
  );

  it.each(["post", "patch", "delete"] as const)(
    "lets a %s from the web app through",
    async (method) => {
      const response = await request(server)
        [method]("/anything")
        .set("origin", WEB_ORIGIN);
      expect(response.status).toBe(204);
    },
  );

  describe.each(["post", "patch", "delete"] as const)("a %s", (method) => {
    it.each([
      ["another site", "https://evil.example"],
      ["a lookalike address", "https://app.example.com.evil.example"],
      ["the web app over http", "http://app.example.com"],
    ])("from %s gets 403", async (_label, origin) => {
      const response = await request(server)
        [method]("/anything")
        .set("origin", origin);
      expect(response.status).toBe(403);
      expect(response.body).toEqual(REFUSED);
    });

    it("with no Origin gets 403", async () => {
      const response = await request(server)[method]("/anything");
      expect(response.status).toBe(403);
      expect(response.body).toEqual(REFUSED);
    });
  });
});

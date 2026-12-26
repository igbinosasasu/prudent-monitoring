import type { NestExpressApplication } from "@nestjs/platform-express";
import request from "supertest";
import type { App } from "supertest/types";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AUTH_BASE_PATH, SERVED_AUTH_PATHS } from "../dist/auth/auth.js";
import {
  startTestApp,
  TEST_PASSWORD,
  uniqueAddress,
  WEB_ORIGIN,
} from "./test-app";

interface Schema {
  $ref?: string;
  type?: string;
  required?: string[];
  properties?: Record<string, Schema>;
  items?: Schema;
  oneOf?: Schema[];
  enum?: unknown[];
}

interface Document {
  servers: { url: string; description?: string }[];
  tags: { name: string }[];
  paths: Record<string, Record<string, Operation>>;
  components: { schemas: Record<string, Schema> };
}

interface Operation {
  responses: Record<
    string,
    { content?: { "application/json"?: { schema: Schema } } }
  >;
}

let app: NestExpressApplication;
let server: App;
let docs: Document;

beforeAll(async () => {
  app = await startTestApp();
  server = app.getHttpServer();
  docs = (await request(server).get("/api/docs/openapi.json")).body;
});

afterAll(() => app.close());

/** Every way a value breaks the described schema; empty when it fits. */
function mismatches(value: unknown, schema: Schema, at = "reply"): string[] {
  if (schema.$ref) {
    const name = schema.$ref.replace("#/components/schemas/", "");
    const target = docs.components.schemas[name];
    return target ? mismatches(value, target, at) : [`${at}: no ${name}`];
  }
  if (schema.oneOf) {
    const fits = schema.oneOf.some(
      (choice) => mismatches(value, choice, at).length === 0,
    );
    return fits ? [] : [`${at}: fits none of its choices`];
  }
  if (schema.enum && !schema.enum.includes(value)) {
    return [`${at}: ${String(value)} is not listed`];
  }
  switch (schema.type) {
    case "null":
      return value === null ? [] : [`${at}: should be null`];
    case "string":
      return typeof value === "string" ? [] : [`${at}: should be text`];
    case "boolean":
      return typeof value === "boolean"
        ? []
        : [`${at}: should be true or false`];
    case "integer":
      return Number.isInteger(value) ? [] : [`${at}: should be a whole number`];
    case "array":
      return Array.isArray(value)
        ? value.flatMap((item, index) =>
            schema.items
              ? mismatches(item, schema.items, `${at}.${index}`)
              : [],
          )
        : [`${at}: should be a list`];
    case "object": {
      if (typeof value !== "object" || value === null || Array.isArray(value)) {
        return [`${at}: should be an object`];
      }
      const missing = (schema.required ?? [])
        .filter((key) => !(key in value))
        .map((key) => `${at}.${key}: missing`);
      const wrong = Object.entries(schema.properties ?? {}).flatMap(
        ([key, property]) =>
          key in value
            ? mismatches(Reflect.get(value, key), property, `${at}.${key}`)
            : [],
      );
      return [...missing, ...wrong];
    }
    default:
      return [];
  }
}

function described(path: string, status: number): Schema {
  const schema =
    docs.paths[path]?.post?.responses[String(status)]?.content?.[
      "application/json"
    ]?.schema;
  if (!schema) throw new Error(`No ${status} described for ${path}`);
  return schema;
}

describe("API docs", () => {
  it("serves the page and the document under /api/docs", async () => {
    const page = await request(server).get("/api/docs/");
    expect(page.status).toBe(200);
    expect(page.text).toContain("swagger-ui");
    const operations = Object.values(docs.paths).flatMap((path) =>
      Object.keys(path),
    );
    expect(operations).toHaveLength(46);
  });

  it("lists the web app's address first, then the page's own", () => {
    expect(docs.servers).toEqual([
      { url: WEB_ORIGIN, description: "Web app address: use this one" },
      { url: "/", description: "The address this page is open on" },
    ]);
    expect(docs.tags[0]?.name).toBe("Sign in");
  });

  it("describes exactly the auth routes the API serves", () => {
    const authPaths = Object.keys(docs.paths).filter((path) =>
      path.startsWith(AUTH_BASE_PATH),
    );
    expect(authPaths.sort()).toEqual(
      SERVED_AUTH_PATHS.map((path) => `${AUTH_BASE_PATH}${path}`).sort(),
    );
  });

  it("matches a real sign-in, a wrong password and a sign-out", async () => {
    const signInPath = `${AUTH_BASE_PATH}/sign-in/email`;
    const signOutPath = `${AUTH_BASE_PATH}/sign-out`;
    const send = (path: string, body: object, cookie = "") =>
      request(server)
        .post(path)
        .set("origin", WEB_ORIGIN)
        .set("x-forwarded-for", uniqueAddress())
        .set("cookie", cookie)
        .send(body);

    const signedIn = await send(signInPath, {
      email: "analyst@prudent.example",
      password: TEST_PASSWORD,
    });
    expect(signedIn.status).toBe(200);
    expect(signedIn.headers["set-cookie"]?.[0]).toMatch(
      /^better-auth\.session_token=/,
    );
    expect(mismatches(signedIn.body, described(signInPath, 200))).toEqual([]);

    const wrong = await send(signInPath, {
      email: "analyst@prudent.example",
      password: "not-the-password",
    });
    expect(wrong.status).toBe(401);
    expect(mismatches(wrong.body, described(signInPath, 401))).toEqual([]);

    const refused = await request(server).post(signInPath).send({});
    expect(refused.status).toBe(403);
    expect(mismatches(refused.body, described(signInPath, 403))).toEqual([]);

    const cookie = signedIn.headers["set-cookie"]?.[0]?.split(";")[0] ?? "";
    const signedOut = await send(signOutPath, {}, cookie);
    expect(signedOut.status).toBe(200);
    expect(mismatches(signedOut.body, described(signOutPath, 200))).toEqual([]);
  });
});

import { ForbiddenException } from "@nestjs/common";
import { PATH_METADATA } from "@nestjs/common/constants";
import { ModulesContainer, NestFactory, Reflector } from "@nestjs/core";
import { ExecutionContextHost } from "@nestjs/core/helpers/execution-context-host";
import { createDatabase } from "@prudent/db";
import { afterAll, describe, expect, it } from "vitest";
import { scopeFor } from "../dist/access/access-scope.js";
import { ACCESS_RULE } from "../dist/access/access.decorators.js";
import { AccessGuard } from "../dist/access/access.guard.js";
import { AppModule } from "../dist/app.module.js";
import { AuditService } from "../dist/audit/audit.service.js";
import { createAuth } from "../dist/auth/auth.js";
import { HealthController } from "../dist/health/health.controller.js";
import { testConfig } from "./test-app";

// A real auth instance whose pool never connects: these tests stop before the
// guard would ask for a session.
const database = createDatabase(testConfig().databaseUrl);
const auth = createAuth(testConfig(), database.db, new AuditService());
afterAll(() => database.pool.end());

class UndeclaredController {
  read(): string {
    return "should never be reached";
  }
}

describe("access guard", () => {
  it("refuses a route that declares no role", async () => {
    const guard = new AccessGuard(new Reflector(), auth);
    const context = new ExecutionContextHost(
      [{ headers: {} }, {}],
      UndeclaredController,
      UndeclaredController.prototype.read,
    );
    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it("lets a public route through without a session", async () => {
    const guard = new AccessGuard(new Reflector(), auth);
    const context = new ExecutionContextHost(
      [{ headers: {} }, {}],
      HealthController,
      HealthController.prototype.read,
    );
    await expect(guard.canActivate(context)).resolves.toBe(true);
  });
});

describe("every registered route", () => {
  it("declares its roles or that it is public", async () => {
    // Building the app opens no database connection, so this needs no server.
    const app = await NestFactory.create(AppModule.forRoot(testConfig()), {
      logger: false,
    });
    const routes: string[] = [];
    const undeclared: string[] = [];
    for (const module of app.get(ModulesContainer).values()) {
      for (const wrapper of module.controllers.values()) {
        const controller: unknown = wrapper.metatype;
        if (typeof controller !== "function") continue;
        const prototype: object = controller.prototype;
        for (const name of Object.getOwnPropertyNames(prototype)) {
          // The constructor carries the controller's own path, not a route.
          if (name === "constructor") continue;
          const handler: unknown = Reflect.get(prototype, name);
          if (
            typeof handler !== "function" ||
            Reflect.getMetadata(PATH_METADATA, handler) === undefined
          ) {
            continue;
          }
          const route = `${controller.name}.${name}`;
          routes.push(route);
          const rule =
            Reflect.getMetadata(ACCESS_RULE, handler) ??
            Reflect.getMetadata(ACCESS_RULE, controller);
          if (rule === undefined) undeclared.push(route);
        }
      }
    }
    await app.close();

    expect(routes).toEqual(
      expect.arrayContaining([
        "HealthController.read",
        "MeController.read",
        "TransactionsController.list",
        "TransactionsController.read",
      ]),
    );
    expect(undeclared).toEqual([]);
  });
});

describe("scopeFor", () => {
  it("gives Prudent staff no organisation", () => {
    expect(scopeFor({ id: "u1", role: "prudent_verifier" })).toEqual({
      party: "prudent",
      userId: "u1",
      role: "prudent_verifier",
    });
  });

  it("ties an investor to its organisation", () => {
    expect(
      scopeFor({ id: "u2", role: "investor", organisationId: "org" }),
    ).toEqual({ party: "investor", userId: "u2", organisationId: "org" });
  });

  it("refuses an investee with no organisation", () => {
    expect(() => scopeFor({ id: "u3", role: "investee" })).toThrow(
      "User u3 has no organisation",
    );
  });
});

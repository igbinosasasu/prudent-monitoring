import { PATH_METADATA } from "@nestjs/common/constants";
import { ModulesContainer, NestFactory } from "@nestjs/core";
import { describe, expect, it } from "vitest";
import { ACCESS_RULE } from "../dist/access/access.decorators.js";
import { AppModule } from "../dist/app.module.js";
import { testConfig } from "./test-app";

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

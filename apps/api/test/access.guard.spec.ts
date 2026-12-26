import {
  ForbiddenException,
  UnauthorizedException,
  type Type,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { ExecutionContextHost } from "@nestjs/core/helpers/execution-context-host";
import { createDatabase } from "@prudent/db";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import type { UserRole } from "../dist/access/access-scope.js";
import { AccessGuard } from "../dist/access/access.guard.js";
import { AuditService } from "../dist/audit/audit.service.js";
import { createAuth } from "../dist/auth/auth.js";
import { HealthController } from "../dist/health/health.controller.js";
import { TransactionsController } from "../dist/transactions/transactions.controller.js";
import { testConfig } from "./test-app";

// A real auth instance whose pool never connects: the session lookup is
// replaced in each test, so no database is needed.
const database = createDatabase(testConfig().databaseUrl);
const auth = createAuth(testConfig(), database.db, new AuditService());
const guard = new AccessGuard(new Reflector(), auth);
afterEach(() => vi.restoreAllMocks());
afterAll(() => database.pool.end());

type Session = NonNullable<Awaited<ReturnType<typeof auth.api.getSession>>>;

function sessionOf(role: UserRole, organisationId: string | null): Session {
  const now = new Date();
  return {
    session: {
      id: "session-1",
      token: "token-1",
      userId: "user-1",
      expiresAt: now,
      createdAt: now,
      updatedAt: now,
      ipAddress: null,
      userAgent: null,
    },
    user: {
      id: "user-1",
      name: "Test Person",
      email: "person@example.com",
      emailVerified: true,
      image: null,
      createdAt: now,
      updatedAt: now,
      role,
      organisationId,
      organisationKind: null,
    },
  };
}

function signedInAs(session: Session | null) {
  vi.spyOn(auth.api, "getSession").mockResolvedValue(session);
}

class UndeclaredController {
  read(): string {
    return "should never be reached";
  }
}

function contextFor(controller: Type, handler: (...args: never[]) => unknown) {
  const request: { headers: object; accessScope?: unknown } = { headers: {} };
  return {
    request,
    context: new ExecutionContextHost([request, {}], controller, handler),
  };
}

describe("access guard", () => {
  it("answers 401 when no one is signed in", async () => {
    signedInAs(null);
    const { context } = contextFor(
      TransactionsController,
      TransactionsController.prototype.list,
    );
    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it("answers 403 when the role may not use the route", async () => {
    signedInAs(sessionOf("investor", "org-a"));
    const { context } = contextFor(
      TransactionsController,
      TransactionsController.prototype.create,
    );
    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it("lets the right role through and records who is asking", async () => {
    signedInAs(sessionOf("investor", "org-a"));
    const { context, request } = contextFor(
      TransactionsController,
      TransactionsController.prototype.list,
    );
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(request.accessScope).toEqual({
      party: "investor",
      userId: "user-1",
      organisationId: "org-a",
    });
  });

  it("refuses a route that declares no role", async () => {
    const lookup = vi.spyOn(auth.api, "getSession");
    const { context } = contextFor(
      UndeclaredController,
      UndeclaredController.prototype.read,
    );
    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(lookup).not.toHaveBeenCalled();
  });

  it("lets a public route through without asking for a session", async () => {
    const lookup = vi.spyOn(auth.api, "getSession");
    const { context } = contextFor(
      HealthController,
      HealthController.prototype.read,
    );
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(lookup).not.toHaveBeenCalled();
  });
});

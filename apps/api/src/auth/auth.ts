import {
  account,
  session,
  user,
  userRole,
  verification,
  type Database,
} from "@prudent/db";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import type { AuditService } from "../audit/audit.service";
import type { AppConfig } from "../config";

export const AUTH_BASE_PATH = "/api/auth";

const SESSION_DAYS = 7;

// The only Better Auth endpoints served. Accounts are created by Prudent, so
// sign-up, profile changes, password reset and session listing have no use
// here. http.setup.ts mounts these alone; every other auth path is a 404.
export const SIGN_IN_PATH = "/sign-in/email";
export const SIGN_OUT_PATH = "/sign-out";
export const SERVED_AUTH_PATHS = [SIGN_IN_PATH, SIGN_OUT_PATH] as const;

export function createAuth(
  config: AppConfig,
  db: Database,
  audit: AuditService,
) {
  return betterAuth({
    appName: "Prudent Monitoring",
    // The browser reaches the API through the web app's /api rewrite, so the
    // web origin is the only address it ever sees.
    baseURL: config.webOrigin,
    basePath: AUTH_BASE_PATH,
    secret: config.betterAuthSecret,
    trustedOrigins: [config.webOrigin],
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: { user, session, account, verification },
    }),
    emailAndPassword: { enabled: true, disableSignUp: true },
    user: {
      // input: false means no request can set these; only Prudent's own code
      // and the seed write them.
      additionalFields: {
        role: { type: [...userRole.enumValues], required: true, input: false },
        organisationId: { type: "string", required: false, input: false },
        organisationKind: { type: "string", required: false, input: false },
      },
    },
    session: {
      expiresIn: SESSION_DAYS * 24 * 60 * 60,
      // Every request reads the session row, so signing out or a role change
      // takes effect on the next request rather than when a cache expires.
      cookieCache: { enabled: false },
    },
    rateLimit: {
      // Better Auth limits only in production by default; this limit is part
      // of the design, so it is on everywhere, tests included.
      enabled: true,
      storage: "memory",
      window: 60,
      max: 100,
      customRules: { [SIGN_IN_PATH]: { window: 60, max: 10 } },
    },
    advanced: {
      useSecureCookies: config.webOrigin.startsWith("https://"),
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax" },
      ipAddress: { ipAddressHeaders: [config.clientIpHeader] },
    },
    telemetry: { enabled: false },
    databaseHooks: {
      session: {
        create: {
          after: async (created, context) => {
            if (context?.path !== SIGN_IN_PATH) return;
            await audit.record(db, {
              actorId: created.userId,
              action: "auth.signed_in",
              entityType: "user",
              entityId: created.userId,
              details: {
                ipAddress: created.ipAddress ?? null,
                userAgent: created.userAgent ?? null,
              },
            });
          },
        },
        delete: {
          after: async (deleted, context) => {
            // Expired sessions are also deleted; only a real sign-out counts.
            if (context?.path !== SIGN_OUT_PATH) return;
            await audit.record(db, {
              actorId: deleted.userId,
              action: "auth.signed_out",
              entityType: "user",
              entityId: deleted.userId,
            });
          },
        },
      },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;

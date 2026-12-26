import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadConfig } from "../dist/config.js";

const SECRET = "a-valid-secret-that-is-long-enough-123";

beforeEach(() => {
  // Every setting is given here, so a developer's .env cannot fill a gap.
  vi.stubEnv("DATABASE_URL", "postgres://user:pass@localhost:5432/prudent");
  vi.stubEnv("BETTER_AUTH_SECRET", SECRET);
  vi.stubEnv("WEB_ORIGIN", "https://app.example.com");
  vi.stubEnv("PORT", "3001");
  vi.stubEnv("CLIENT_IP_HEADER", "x-forwarded-for");
  vi.stubEnv("STORAGE_DRIVER", "local");
  vi.stubEnv("STORAGE_DIR", "./storage");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

function problemWith(): string {
  try {
    loadConfig();
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  throw new Error("loadConfig accepted invalid settings");
}

describe("loadConfig", () => {
  it("loads valid settings", () => {
    expect(loadConfig()).toMatchObject({
      databaseUrl: "postgres://user:pass@localhost:5432/prudent",
      betterAuthSecret: SECRET,
      webOrigin: "https://app.example.com",
      port: 3001,
      clientIpHeader: "x-forwarded-for",
      storage: { driver: "local", directory: "./storage" },
    });
  });

  it("names a secret that is too short, without showing it", () => {
    vi.stubEnv("BETTER_AUTH_SECRET", "short-secret-value");
    const message = problemWith();
    expect(message).toContain(
      "BETTER_AUTH_SECRET must be at least 32 characters",
    );
    expect(message).not.toContain("short-secret-value");
  });

  it("names a WEB_ORIGIN that has a path", () => {
    vi.stubEnv("WEB_ORIGIN", "https://app.example.com/portal");
    expect(problemWith()).toContain(
      "WEB_ORIGIN must be an origin such as https://app.example.com, with no path",
    );
  });

  it.each(["0", "65536", "3001.5", "web"])("names a PORT of %s", (port) => {
    vi.stubEnv("PORT", port);
    expect(problemWith()).toContain(
      "PORT must be a whole number from 1 to 65535",
    );
  });

  it("reports every problem at once", () => {
    vi.stubEnv("BETTER_AUTH_SECRET", "short-secret-value");
    vi.stubEnv("PORT", "web");
    expect(problemWith()).toBe(
      "Invalid configuration: BETTER_AUTH_SECRET must be at least 32 characters; PORT must be a whole number from 1 to 65535.",
    );
  });
});

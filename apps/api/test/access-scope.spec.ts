import { describe, expect, it } from "vitest";
import { scopeFor } from "../dist/access/access-scope.js";

describe("scopeFor", () => {
  it.each(["prudent_analyst", "prudent_verifier"] as const)(
    "gives a %s the Prudent scope with no organisation",
    (role) => {
      expect(scopeFor({ id: "u1", role, organisationId: "ignored" })).toEqual({
        party: "prudent",
        userId: "u1",
        role,
      });
    },
  );

  it.each(["investor", "investee"] as const)(
    "ties an %s to its organisation",
    (role) => {
      expect(scopeFor({ id: "u2", role, organisationId: "org" })).toEqual({
        party: role,
        userId: "u2",
        organisationId: "org",
      });
    },
  );

  it.each(["investor", "investee"] as const)(
    "refuses an %s with no organisation",
    (role) => {
      expect(() => scopeFor({ id: "u3", role, organisationId: null })).toThrow(
        "User u3 has no organisation",
      );
    },
  );
});

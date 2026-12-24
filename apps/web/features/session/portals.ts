import type { api } from "@prudent/api-client";

export type CurrentUser = Awaited<ReturnType<typeof api.me.read>>;
export type Portal = "prudent" | "investor" | "investee";

export function portalFor(role: CurrentUser["role"]): Portal {
  switch (role) {
    case "prudent_analyst":
    case "prudent_verifier":
      return "prudent";
    case "investor":
      return "investor";
    case "investee":
      return "investee";
  }
}

export const ROLE_LABELS: Record<CurrentUser["role"], string> = {
  prudent_analyst: "Prudent analyst",
  prudent_verifier: "Prudent verifier",
  investor: "Investor",
  investee: "Investee",
};

import { investments, transactions, type userRole } from "@prudent/db";
import { eq, sql, type SQL } from "drizzle-orm";

export type UserRole = (typeof userRole.enumValues)[number];

export const PRUDENT_ROLES = ["prudent_analyst", "prudent_verifier"] as const;
export const ALL_ROLES = [...PRUDENT_ROLES, "investor", "investee"] as const;

/**
 * Who is asking, reduced to what decides what they may see. Built from the
 * session in one place, then passed to every repository as its first argument.
 */
export type AccessScope =
  | {
      party: "prudent";
      userId: string;
      role: (typeof PRUDENT_ROLES)[number];
    }
  | { party: "investor"; userId: string; organisationId: string }
  | { party: "investee"; userId: string; organisationId: string };

export interface SessionUser {
  id: string;
  role: UserRole;
  organisationId?: string | null;
}

export function scopeFor(user: SessionUser): AccessScope {
  switch (user.role) {
    case "prudent_analyst":
    case "prudent_verifier":
      return { party: "prudent", userId: user.id, role: user.role };
    case "investor":
    case "investee": {
      // The database refuses an investor or investee without an organisation,
      // so reaching this means the row was changed outside the application.
      if (!user.organisationId) {
        throw new Error(`User ${user.id} has no organisation`);
      }
      return {
        party: user.role,
        userId: user.id,
        organisationId: user.organisationId,
      };
    }
  }
}

/**
 * The one rule for which transactions a scope can see. Prudent sees all, an
 * investee its own, and an investor any it has an investment in, closed or not:
 * closing never ends contractual access to the records.
 */
export function visibleTransactions(scope: AccessScope): SQL {
  switch (scope.party) {
    case "prudent":
      return sql`true`;
    case "investee":
      return eq(transactions.investeeId, scope.organisationId);
    case "investor":
      return sql`exists (select 1 from ${investments} where ${investments.transactionId} = ${transactions.id} and ${investments.investorId} = ${scope.organisationId})`;
  }
}

/**
 * Which investments' amounts a scope may read. An investor sees only its own,
 * never another investor's name or amount in the same transaction.
 */
export function visibleInvestments(scope: AccessScope): SQL {
  return scope.party === "investor"
    ? eq(investments.investorId, scope.organisationId)
    : sql`true`;
}

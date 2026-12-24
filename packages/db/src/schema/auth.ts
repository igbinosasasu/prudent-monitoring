import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  foreignKey,
  index,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { createdAt, updatedAt } from "./columns.js";
import { organisationKind, userRole } from "./enums.js";
import { organisations } from "./organisations.js";

// The four tables below follow Better Auth 1.7's core schema. Better Auth
// creates text ids itself, so these tables do not use uuid keys.

export const user = pgTable(
  "user",
  {
    id: text().primaryKey(),
    name: text().notNull(),
    email: text().notNull().unique(),
    emailVerified: boolean().notNull().default(false),
    image: text(),
    role: userRole().notNull(),
    organisationId: uuid(),
    organisationKind: organisationKind(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    foreignKey({
      name: "user_organisation_fk",
      columns: [t.organisationId, t.organisationKind],
      foreignColumns: [organisations.id, organisations.kind],
    }).onDelete("restrict"),
    // Prudent staff work across every organisation, so they belong to none.
    // Investors and investees see only their own organisation's records,
    // which is why they must have one of the matching kind.
    check(
      "user_organisation_matches_role",
      sql`case ${t.role}
        when 'investor' then ${t.organisationId} is not null and ${t.organisationKind} = 'investor'
        when 'investee' then ${t.organisationId} is not null and ${t.organisationKind} = 'investee'
        else ${t.organisationId} is null and ${t.organisationKind} is null
      end`,
    ),
  ],
);

export const session = pgTable(
  "session",
  {
    id: text().primaryKey(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    token: text().notNull().unique(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    ipAddress: text(),
    userAgent: text(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (t) => [index("session_user_id_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text().primaryKey(),
    accountId: text().notNull(),
    providerId: text().notNull(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text(),
    refreshToken: text(),
    idToken: text(),
    accessTokenExpiresAt: timestamp({ withTimezone: true }),
    refreshTokenExpiresAt: timestamp({ withTimezone: true }),
    scope: text(),
    password: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("account_user_id_idx").on(t.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text().primaryKey(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("verification_identifier_idx").on(t.identifier)],
);

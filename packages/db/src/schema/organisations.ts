import { pgTable, text, unique } from "drizzle-orm/pg-core";
import { createdAt, id, updatedAt } from "./columns.js";
import { organisationKind } from "./enums.js";

export const organisations = pgTable(
  "organisations",
  {
    id: id(),
    kind: organisationKind().notNull(),
    name: text().notNull(),
    sector: text().notNull(),
    location: text().notNull(),
    contactName: text().notNull(),
    contactEmail: text().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  // Lets other tables reference (id, kind), so an investor can only ever
  // point at an investor organisation and an investee at an investee.
  (t) => [unique("organisations_id_kind_unique").on(t.id, t.kind)],
);

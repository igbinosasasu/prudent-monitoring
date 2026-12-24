import { bigint, timestamp, uuid } from "drizzle-orm/pg-core";

export const id = () => uuid().primaryKey().defaultRandom();

export const createdAt = () =>
  timestamp({ withTimezone: true }).notNull().defaultNow();

export const updatedAt = () =>
  timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

// Kobo, kilograms and bytes are whole numbers that can pass 2^31, and every
// value stays well inside 2^53, so number mode is exact.
export const wholeNumber = () => bigint({ mode: "number" });

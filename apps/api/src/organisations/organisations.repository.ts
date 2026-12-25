import { Injectable } from "@nestjs/common";
import { organisations, type DatabaseExecutor } from "@prudent/db";
import { and, asc, count, eq, ilike, inArray } from "drizzle-orm";
import { DatabaseConnection } from "../database.connection";
import type {
  CreateOrganisationInput,
  Organisation,
  OrganisationKind,
  OrganisationMatches,
  UpdateOrganisationInput,
} from "./organisation.types";

export const SEARCH_LIMIT = 20;

/** LIKE treats % and _ as wildcards; typed ones mean themselves. */
function containing(text: string): string {
  return `%${text.replace(/[\\%_]/g, (character) => `\\${character}`)}%`;
}

const columns = {
  id: organisations.id,
  kind: organisations.kind,
  name: organisations.name,
  sector: organisations.sector,
  location: organisations.location,
  contactName: organisations.contactName,
  contactEmail: organisations.contactEmail,
};

// Organisations are Prudent's own records, so these queries take no access
// scope: only Prudent roles reach the routes that call them.
@Injectable()
export class OrganisationsRepository {
  constructor(private readonly connection: DatabaseConnection) {}

  list(kind: OrganisationKind | undefined): Promise<Organisation[]> {
    return this.connection.db
      .select(columns)
      .from(organisations)
      .where(kind ? eq(organisations.kind, kind) : undefined)
      .orderBy(asc(organisations.name));
  }

  async search(
    kind: OrganisationKind,
    text: string,
  ): Promise<OrganisationMatches> {
    const where = and(
      eq(organisations.kind, kind),
      text ? ilike(organisations.name, containing(text)) : undefined,
    );
    const [matches, [counted]] = await Promise.all([
      this.connection.db
        .select(columns)
        .from(organisations)
        .where(where)
        .orderBy(asc(organisations.name), asc(organisations.id))
        .limit(SEARCH_LIMIT),
      this.connection.db
        .select({ total: count() })
        .from(organisations)
        .where(where),
    ]);
    return { matches, total: counted?.total ?? 0 };
  }

  async find(
    executor: DatabaseExecutor,
    id: string,
  ): Promise<Organisation | null> {
    const [row] = await executor
      .select(columns)
      .from(organisations)
      .where(eq(organisations.id, id));
    return row ?? null;
  }

  /** The kind of each organisation that exists among the ids given. */
  async kinds(
    executor: DatabaseExecutor,
    ids: readonly string[],
  ): Promise<Map<string, OrganisationKind>> {
    if (ids.length === 0) return new Map();
    const rows = await executor
      .select({ id: organisations.id, kind: organisations.kind })
      .from(organisations)
      .where(inArray(organisations.id, [...ids]));
    return new Map(rows.map((row) => [row.id, row.kind]));
  }

  async create(
    executor: DatabaseExecutor,
    input: CreateOrganisationInput,
  ): Promise<Organisation> {
    const [row] = await executor
      .insert(organisations)
      .values(input)
      .returning(columns);
    if (!row) throw new Error("Insert returned no organisation");
    return row;
  }

  async update(
    executor: DatabaseExecutor,
    id: string,
    changes: UpdateOrganisationInput,
  ): Promise<Organisation> {
    const [row] = await executor
      .update(organisations)
      .set({ ...changes, updatedAt: new Date() })
      .where(eq(organisations.id, id))
      .returning(columns);
    if (!row) throw new Error(`Organisation ${id} vanished during update`);
    return row;
  }
}

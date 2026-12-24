import { Injectable } from "@nestjs/common";
import { organisations, user } from "@prudent/db";
import { eq } from "drizzle-orm";
import type { AccessScope } from "../access/access-scope";
import { DatabaseConnection } from "../database.connection";
import type { CurrentUser } from "./me.types";

@Injectable()
export class MeRepository {
  constructor(private readonly connection: DatabaseConnection) {}

  async read(scope: AccessScope): Promise<CurrentUser | null> {
    const [row] = await this.connection.db
      .select({
        name: user.name,
        email: user.email,
        role: user.role,
        organisationName: organisations.name,
      })
      .from(user)
      .leftJoin(organisations, eq(organisations.id, user.organisationId))
      .where(eq(user.id, scope.userId));
    return row ?? null;
  }
}

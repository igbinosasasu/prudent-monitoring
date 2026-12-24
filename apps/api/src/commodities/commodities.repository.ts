import { Injectable } from "@nestjs/common";
import { commodities } from "@prudent/db";
import { asc } from "drizzle-orm";
import { DatabaseConnection } from "../database.connection";
import type { Commodity } from "./commodity.types";

@Injectable()
export class CommoditiesRepository {
  constructor(private readonly connection: DatabaseConnection) {}

  list(): Promise<Commodity[]> {
    return this.connection.db
      .select({
        id: commodities.id,
        slug: commodities.slug,
        name: commodities.name,
      })
      .from(commodities)
      .orderBy(asc(commodities.name));
  }
}

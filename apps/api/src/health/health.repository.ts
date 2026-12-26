import { Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";
import { DatabaseConnection } from "../database.connection";

@Injectable()
export class HealthRepository {
  constructor(private readonly connection: DatabaseConnection) {}

  async ping(): Promise<void> {
    await this.connection.db.execute(sql`select 1`);
  }
}

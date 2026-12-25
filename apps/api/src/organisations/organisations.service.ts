import { Injectable, NotFoundException } from "@nestjs/common";
import type { AccessScope } from "../access/access-scope";
import { AuditService } from "../audit/audit.service";
import { DatabaseConnection } from "../database.connection";
import type {
  CreateOrganisationInput,
  Organisation,
  OrganisationKind,
  OrganisationMatches,
  OrganisationSearch,
  UpdateOrganisationInput,
} from "./organisation.types";
import { OrganisationsRepository } from "./organisations.repository";

const NOT_FOUND = "Organisation not found.";

@Injectable()
export class OrganisationsService {
  constructor(
    private readonly connection: DatabaseConnection,
    private readonly organisations: OrganisationsRepository,
    private readonly audit: AuditService,
  ) {}

  list(kind: OrganisationKind | undefined): Promise<Organisation[]> {
    return this.organisations.list(kind);
  }

  search(query: OrganisationSearch): Promise<OrganisationMatches> {
    return this.organisations.search(query.kind, query.text?.trim() ?? "");
  }

  async read(id: string): Promise<Organisation> {
    const found = await this.organisations.find(this.connection.db, id);
    if (!found) throw new NotFoundException(NOT_FOUND);
    return found;
  }

  create(
    scope: AccessScope,
    input: CreateOrganisationInput,
  ): Promise<Organisation> {
    return this.connection.db.transaction(async (tx) => {
      const created = await this.organisations.create(tx, input);
      await this.audit.record(tx, {
        actorId: scope.userId,
        action: "organisation.created",
        entityType: "organisation",
        entityId: created.id,
        details: { after: created },
      });
      return created;
    });
  }

  update(
    scope: AccessScope,
    id: string,
    changes: UpdateOrganisationInput,
  ): Promise<Organisation> {
    return this.connection.db.transaction(async (tx) => {
      const before = await this.organisations.find(tx, id);
      if (!before) throw new NotFoundException(NOT_FOUND);
      const after = await this.organisations.update(tx, id, changes);
      await this.audit.record(tx, {
        actorId: scope.userId,
        action: "organisation.updated",
        entityType: "organisation",
        entityId: id,
        details: { before, after },
      });
      return after;
    });
  }
}

import { TypedBody, TypedParam, TypedQuery, TypedRoute } from "@nestia/core";
import { Controller } from "@nestjs/common";
import type { tags } from "typia";
import { PRUDENT_ROLES, type AccessScope } from "../access/access-scope";
import { Roles, Scope } from "../access/access.decorators";
import type {
  CreateOrganisationInput,
  Organisation,
  OrganisationMatches,
  OrganisationQuery,
  OrganisationSearch,
  UpdateOrganisationInput,
} from "./organisation.types";
import { OrganisationsService } from "./organisations.service";

@Roles(...PRUDENT_ROLES)
@Controller("organisations")
export class OrganisationsController {
  constructor(private readonly organisations: OrganisationsService) {}

  @TypedRoute.Get()
  list(@TypedQuery() query: OrganisationQuery): Promise<Organisation[]> {
    return this.organisations.list(query.kind);
  }

  // Declared before :id, so "search" is never read as an id.
  @TypedRoute.Get("search")
  search(
    @TypedQuery() query: OrganisationSearch,
  ): Promise<OrganisationMatches> {
    return this.organisations.search(query);
  }

  @TypedRoute.Get(":id")
  read(
    @TypedParam("id") id: string & tags.Format<"uuid">,
  ): Promise<Organisation> {
    return this.organisations.read(id);
  }

  @TypedRoute.Post()
  create(
    @Scope() scope: AccessScope,
    @TypedBody() input: CreateOrganisationInput,
  ): Promise<Organisation> {
    return this.organisations.create(scope, input);
  }

  @TypedRoute.Patch(":id")
  update(
    @Scope() scope: AccessScope,
    @TypedParam("id") id: string & tags.Format<"uuid">,
    @TypedBody() changes: UpdateOrganisationInput,
  ): Promise<Organisation> {
    return this.organisations.update(scope, id, changes);
  }
}

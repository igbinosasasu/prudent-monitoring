import { TypedRoute } from "@nestia/core";
import { Controller, NotFoundException } from "@nestjs/common";
import type { AccessScope } from "../access/access-scope";
import { ALL_ROLES } from "../access/access-scope";
import { Roles, Scope } from "../access/access.decorators";
import { MeRepository } from "./me.repository";
import type { CurrentUser } from "./me.types";

@Controller("me")
export class MeController {
  constructor(private readonly me: MeRepository) {}

  /**
   * Returns the signed-in person's name, email, role and organisation name, for anyone signed in.
   *
   * @tag Account
   * @security cookie
   */
  @Roles(...ALL_ROLES)
  @TypedRoute.Get()
  async read(@Scope() scope: AccessScope): Promise<CurrentUser> {
    const current = await this.me.read(scope);
    if (!current) throw new NotFoundException("Account not found.");
    return current;
  }
}

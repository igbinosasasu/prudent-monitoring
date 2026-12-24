import {
  createParamDecorator,
  SetMetadata,
  type ExecutionContext,
} from "@nestjs/common";
import type { AccessScope, UserRole } from "./access-scope";

export const ACCESS_RULE = Symbol("AccessRule");

export type AccessRule =
  { kind: "public" } | { kind: "roles"; roles: readonly UserRole[] };

export interface ScopedRequest {
  accessScope?: AccessScope;
}

/** Open to anyone, signed in or not. */
export const Public = () =>
  SetMetadata(ACCESS_RULE, { kind: "public" } satisfies AccessRule);

/** Open to signed-in people with one of these roles. */
export const Roles = (...roles: readonly UserRole[]) =>
  SetMetadata(ACCESS_RULE, { kind: "roles", roles } satisfies AccessRule);

/** The caller's access scope, set by the guard before the handler runs. */
export const Scope = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AccessScope => {
    const scope = context
      .switchToHttp()
      .getRequest<ScopedRequest>().accessScope;
    if (!scope) {
      throw new Error("@Scope() used on a route without @Roles()");
    }
    return scope;
  },
);

import {
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { fromNodeHeaders } from "better-auth/node";
import type { IncomingMessage } from "node:http";
import type { Auth } from "../auth/auth";
import { AUTH } from "../tokens";
import { scopeFor } from "./access-scope";
import {
  ACCESS_RULE,
  type AccessRule,
  type ScopedRequest,
} from "./access.decorators";

// Registered globally, so it runs before every route. A route that forgets to
// say who may use it is closed, not open.
@Injectable()
export class AccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(AUTH) private readonly auth: Auth,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const rule = this.reflector.getAllAndOverride<AccessRule | undefined>(
      ACCESS_RULE,
      [context.getHandler(), context.getClass()],
    );
    if (rule === undefined) {
      throw new ForbiddenException("This route does not say who may use it.");
    }
    if (rule.kind === "public") return true;

    const request = context
      .switchToHttp()
      .getRequest<IncomingMessage & ScopedRequest>();
    const session = await this.auth.api.getSession({
      headers: fromNodeHeaders(request.headers),
    });
    if (!session) {
      throw new UnauthorizedException("Sign in to continue.");
    }
    if (!rule.roles.includes(session.user.role)) {
      throw new ForbiddenException("Your role cannot do this.");
    }
    request.accessScope = scopeFor(session.user);
    return true;
  }
}

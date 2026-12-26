import type { ExecutionContext } from "@nestjs/common";
import type { ThrottlerModuleOptions } from "@nestjs/throttler";
import type { ScopedRequest } from "./access.decorators";

export const ONE_MINUTE_MS = 60_000;

/**
 * Limits on costly routes, counted per signed-in person, not per address, so
 * an office sharing one address is not punished. A route opts in with
 * @UseGuards(ThrottlerGuard) and its own @Throttle limit; the global access
 * guard has run by then and set who is asking.
 *
 * Counts are kept in memory, which is right for one API instance. More than
 * one instance would need a shared store, such as Redis.
 */
export const perPersonLimits = {
  // Each limited route sets its own limit; this is the window they share.
  throttlers: [{ ttl: ONE_MINUTE_MS, limit: 1 }],
  getTracker: (_request, context: ExecutionContext) => {
    const scope = context
      .switchToHttp()
      .getRequest<ScopedRequest>().accessScope;
    if (!scope) {
      throw new Error("A limited route must also say which roles may use it");
    }
    return scope.userId;
  },
  errorMessage: (_context, { timeToBlockExpire }) =>
    `You have done this too many times in a minute. Try again in ${timeToBlockExpire} second${timeToBlockExpire === 1 ? "" : "s"}.`,
} satisfies ThrottlerModuleOptions;

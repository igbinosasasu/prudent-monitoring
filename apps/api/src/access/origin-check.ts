import type { RequestHandler } from "express";
import { sendError } from "../http/error-body";

const READ_ONLY_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

// The session cookie goes with any request the browser sends, including one a
// different site triggers. A change is accepted only when the browser says it
// came from the Prudent web app. A request with no Origin is refused too.
export function requireWebOrigin(webOrigin: string): RequestHandler {
  return (request, response, next) => {
    if (
      READ_ONLY_METHODS.has(request.method) ||
      request.headers.origin === webOrigin
    ) {
      next();
      return;
    }
    sendError(
      response,
      403,
      "Changes are accepted only from the Prudent web app.",
    );
  };
}

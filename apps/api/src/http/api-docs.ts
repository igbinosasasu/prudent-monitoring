import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { INestApplication } from "@nestjs/common";
import { SwaggerModule, type OpenAPIObject } from "@nestjs/swagger";

// Under the global prefix, so the page also opens through the web app's /api
// rewrite, where "Try it out" carries the session cookie and the right Origin.
export const API_DOCS_PATH = "api/docs";

// Found from this compiled file (dist/http), not the working directory, so the
// API starts the same from the repository root or from apps/api.
const SWAGGER_FILE = join(__dirname, "..", "..", "swagger.json");

function isOpenApiDocument(value: unknown): value is OpenAPIObject {
  return (
    typeof value === "object" &&
    value !== null &&
    "openapi" in value &&
    typeof value.openapi === "string" &&
    "paths" in value &&
    typeof value.paths === "object"
  );
}

/**
 * Serves the document Nestia generates from the controllers. Swagger is used
 * only to show it, so the routes stay its one source. A missing or broken file
 * stops the start, like a bad setting does.
 */
export function serveApiDocs(app: INestApplication): void {
  let document: unknown;
  try {
    document = JSON.parse(readFileSync(SWAGGER_FILE, "utf8"));
  } catch (error) {
    throw new Error(
      `Cannot read the API document at ${SWAGGER_FILE}. Run pnpm generate:api.`,
      { cause: error },
    );
  }
  if (!isOpenApiDocument(document)) {
    throw new Error(`${SWAGGER_FILE} is not an OpenAPI document.`);
  }
  SwaggerModule.setup(API_DOCS_PATH, app, document, {
    jsonDocumentUrl: `${API_DOCS_PATH}/openapi.json`,
    raw: ["json"],
  });
}

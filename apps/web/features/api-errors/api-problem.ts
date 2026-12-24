import { HttpError } from "@prudent/api-client";

export interface ApiProblem {
  status: number | null;
  message: string;
  /** Field path, such as investments.0.principalKobo, to its message. */
  fields: Record<string, string>;
}

const UNREACHABLE = "Prudent could not be reached. Check your connection.";

// The API answers every error with { statusCode, error, message, fields? }.
// Anything else, such as a network failure, becomes a general message.
export function apiProblem(error: unknown): ApiProblem {
  if (!(error instanceof HttpError)) {
    return { status: null, message: UNREACHABLE, fields: {} };
  }
  let body: unknown = null;
  try {
    body = JSON.parse(error.message);
  } catch {
    body = null;
  }
  const message =
    typeof body === "object" &&
    body !== null &&
    "message" in body &&
    typeof body.message === "string"
      ? body.message
      : "Something went wrong. Try again.";
  const fields: Record<string, string> = {};
  if (typeof body === "object" && body !== null && "fields" in body) {
    const listed: unknown = body.fields;
    if (Array.isArray(listed)) {
      for (const field of listed) {
        if (
          typeof field === "object" &&
          field !== null &&
          "path" in field &&
          typeof field.path === "string" &&
          "message" in field &&
          typeof field.message === "string"
        ) {
          fields[field.path] = field.message;
        }
      }
    }
  }
  return { status: error.status, message, fields };
}

export function isNotFound(error: unknown): boolean {
  return error instanceof HttpError && error.status === 404;
}

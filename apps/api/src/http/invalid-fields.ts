import { BadRequestException } from "@nestjs/common";
import type { FieldProblem } from "./error-body";

export const INVALID_FIELDS_MESSAGE = "Some details need correcting.";

/** A business rule refused some fields; the error filter lists them. */
export class InvalidFieldsException extends BadRequestException {
  constructor(readonly fields: FieldProblem[]) {
    super(INVALID_FIELDS_MESSAGE);
  }
}

interface TypiaError {
  path: string;
  expected: string;
  value: unknown;
}

function isTypiaError(value: unknown): value is TypiaError {
  return (
    typeof value === "object" &&
    value !== null &&
    "path" in value &&
    typeof value.path === "string" &&
    "expected" in value &&
    typeof value.expected === "string"
  );
}

/**
 * Nestia reports what typia expected, such as (number & Type<"int64"> &
 * Minimum<1>). That is turned here into a path the form knows and a sentence a
 * person can act on.
 */
export function typiaFieldProblems(body: unknown): FieldProblem[] {
  if (typeof body !== "object" || body === null) return [];
  const errors: unknown[] =
    "errors" in body && Array.isArray(body.errors) ? body.errors : [body];
  return errors.filter(isTypiaError).map((error) => ({
    path: error.path
      .replace(/^\$input\.?/, "")
      .replaceAll(/\[(\d+)\]/g, ".$1")
      .replace(/^\./, ""),
    message: plainMessage(error.expected, error.value),
  }));
}

function limit(expected: string, tag: string): number | null {
  const match = new RegExp(`${tag}<(\\d+)>`).exec(expected);
  return match ? Number(match[1]) : null;
}

function plainMessage(expected: string, value: unknown): string {
  if (value === undefined) return "This is required.";
  // validateEquals refuses any property the route does not take.
  if (expected === "undefined") return "This cannot be set here.";
  if (expected.includes('Format<"uuid">')) return "Choose one from the list.";
  if (expected.includes('Format<"date">')) return "Enter a real date.";
  if (expected.includes('Format<"email">')) {
    return "Enter an email address, like name@example.com.";
  }
  if (typeof value === "string") {
    const longest = limit(expected, "MaxLength");
    if (longest !== null && value.length > longest) {
      return `Use ${longest} characters or fewer.`;
    }
    if (limit(expected, "MinLength") !== null) return "This is required.";
  }
  if (Array.isArray(value)) {
    const fewest = limit(expected, "MinItems");
    if (fewest !== null && value.length < fewest) return "Add at least one.";
    const most = limit(expected, "MaxItems");
    if (most !== null) return `Add no more than ${most}.`;
  }
  if (typeof value === "number") {
    if (!Number.isInteger(value)) return "Enter a whole number.";
    const lowest = limit(expected, "Minimum");
    if (lowest !== null && value < lowest) {
      return lowest === 1
        ? "Enter an amount above zero."
        : `Enter ${lowest} or more.`;
    }
    const highest = limit(expected, "Maximum");
    if (highest !== null && value > highest) return `Enter ${highest} or less.`;
  }
  return "This value is not valid.";
}

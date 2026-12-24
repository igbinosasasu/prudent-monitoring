import { STATUS_CODES } from "node:http";
import type { Response } from "express";

/** One field that needs correcting, named the way the form names it. */
export interface FieldProblem {
  /** Dotted, with list positions as numbers: investments.0.principalKobo */
  path: string;
  message: string;
}

/** The one shape every error from this API takes. */
export interface ErrorBody {
  statusCode: number;
  error: string;
  message: string;
  /** Present when the request had fields that need correcting. */
  fields?: FieldProblem[];
}

export function sendError(
  response: Response,
  statusCode: number,
  message: string,
  fields?: FieldProblem[],
): void {
  const body: ErrorBody = {
    statusCode,
    error: STATUS_CODES[statusCode] ?? "Error",
    message,
    ...(fields && fields.length > 0 ? { fields } : {}),
  };
  response.status(statusCode).json(body);
}

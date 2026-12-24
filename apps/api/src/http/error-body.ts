import { STATUS_CODES } from "node:http";
import type { Response } from "express";

/** The one shape every error from this API takes. */
export interface ErrorBody {
  statusCode: number;
  error: string;
  message: string;
}

export function sendError(
  response: Response,
  statusCode: number,
  message: string,
): void {
  const body: ErrorBody = {
    statusCode,
    error: STATUS_CODES[statusCode] ?? "Error",
    message,
  };
  response.status(statusCode).json(body);
}

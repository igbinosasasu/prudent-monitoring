import {
  Catch,
  HttpException,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from "@nestjs/common";
import type { Response } from "express";
import { MulterError } from "multer";
import { sendError } from "./error-body";
import {
  INVALID_FIELDS_MESSAGE,
  InvalidFieldsException,
  typiaFieldProblems,
} from "./invalid-fields";

const UNEXPECTED =
  "Something went wrong on our side. Try again, and tell Prudent if it keeps happening.";

// Every error leaves through here. Known errors keep their status and the
// message written for the user; anything else becomes a plain 500, logged in
// full on the server but never sent: no SQL, no stack, nothing that would
// reveal whether a hidden record exists.
@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(ErrorFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    if (exception instanceof InvalidFieldsException) {
      sendError(response, 400, INVALID_FIELDS_MESSAGE, exception.fields);
      return;
    }
    if (exception instanceof HttpException) {
      const fields =
        exception.getStatus() === 400
          ? typiaFieldProblems(exception.getResponse())
          : [];
      sendError(
        response,
        exception.getStatus(),
        fields.length > 0 ? INVALID_FIELDS_MESSAGE : messageOf(exception),
        fields,
      );
      return;
    }
    // Multer reads uploads before the route runs and stops at its limits.
    if (exception instanceof MulterError) {
      sendError(response, 400, INVALID_FIELDS_MESSAGE, [
        {
          path: "file",
          message:
            exception.code === "LIMIT_FILE_SIZE"
              ? "Choose a file of 4 MB or less."
              : "Send one file, in the field named file.",
        },
      ]);
      return;
    }
    const bodyProblem = bodyParserProblem(exception);
    if (bodyProblem) {
      sendError(response, bodyProblem.status, bodyProblem.message);
      return;
    }
    this.logger.error(
      exception instanceof Error ? exception.stack : String(exception),
    );
    sendError(response, 500, UNEXPECTED);
  }
}

function messageOf(exception: HttpException): string {
  const body = exception.getResponse();
  if (typeof body === "string") return body;
  if (typeof body === "object" && body !== null && "message" in body) {
    const { message } = body;
    if (typeof message === "string") return message;
    if (Array.isArray(message)) return message.join(". ");
  }
  return exception.message;
}

// The JSON parser runs before Nest and throws plain errors that carry an HTTP
// status, such as 413 for a body over the limit. Those are the caller's
// mistake, not ours, so they keep their status with a message of our own.
function bodyParserProblem(
  exception: unknown,
): { status: number; message: string } | null {
  if (
    !(exception instanceof Error) ||
    !("status" in exception) ||
    typeof exception.status !== "number"
  ) {
    return null;
  }
  switch (exception.status) {
    case 413:
      return { status: 413, message: "The request body is too large." };
    case 400:
      return { status: 400, message: "The request body is not valid JSON." };
    case 415:
      return { status: 415, message: "The request body must be UTF-8 JSON." };
    default:
      return null;
  }
}

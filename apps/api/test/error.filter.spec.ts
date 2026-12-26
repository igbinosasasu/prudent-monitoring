import { Logger, NotFoundException } from "@nestjs/common";
import { ExecutionContextHost } from "@nestjs/core/helpers/execution-context-host";
import { MulterError } from "multer";
import { beforeAll, describe, expect, it } from "vitest";
import { ErrorFilter } from "../dist/http/error.filter.js";
import { InvalidFieldsException } from "../dist/http/invalid-fields.js";

// An unexpected error is logged in full; the log is not what is under test.
beforeAll(() => Logger.overrideLogger(false));

const UNEXPECTED =
  "Something went wrong on our side. Try again, and tell Prudent if it keeps happening.";

/** What the filter sends, captured from a stand-in for Express's response. */
function reply(exception: unknown): { status: number; body: unknown } {
  const sent: { status: number; body: unknown } = { status: 0, body: null };
  const response = {
    status(code: number) {
      sent.status = code;
      return response;
    },
    json(body: unknown) {
      sent.body = body;
      return response;
    },
  };
  new ErrorFilter().catch(exception, new ExecutionContextHost([{}, response]));
  return sent;
}

/** An error as the JSON body parser throws it: a plain Error with a status. */
function bodyParserError(status: number): Error {
  return Object.assign(new Error(`raw parser text ${status}`), { status });
}

describe("error filter", () => {
  it("keeps a known error's status and message", () => {
    expect(reply(new NotFoundException("Transaction not found."))).toEqual({
      status: 404,
      body: {
        statusCode: 404,
        error: "Not Found",
        message: "Transaction not found.",
      },
    });
  });

  it("lists the fields a business rule refused", () => {
    const fields = [{ path: "title", message: "This is required." }];
    expect(reply(new InvalidFieldsException(fields)).body).toEqual({
      statusCode: 400,
      error: "Bad Request",
      message: "Some details need correcting.",
      fields,
    });
  });

  it("turns anything unexpected into a plain 500 that reveals nothing", () => {
    const sent = reply(
      new Error('relation "secret_table" does not exist at select * from'),
    );
    expect(sent).toEqual({
      status: 500,
      body: {
        statusCode: 500,
        error: "Internal Server Error",
        message: UNEXPECTED,
      },
    });
    expect(JSON.stringify(sent.body)).not.toContain("secret_table");
  });

  it("says a file is too large in words", () => {
    expect(reply(new MulterError("LIMIT_FILE_SIZE", "file")).body).toEqual({
      statusCode: 400,
      error: "Bad Request",
      message: "Some details need correcting.",
      fields: [{ path: "file", message: "Choose a file of 4 MB or less." }],
    });
  });

  it.each([
    [413, "The request body is too large."],
    [400, "The request body is not valid JSON."],
    [415, "The request body must be UTF-8 JSON."],
  ])("gives a body parser %i its own message", (status, message) => {
    const sent = reply(bodyParserError(status));
    expect(sent.status).toBe(status);
    expect(sent.body).toMatchObject({ statusCode: status, message });
    expect(JSON.stringify(sent.body)).not.toContain("raw parser text");
  });
});

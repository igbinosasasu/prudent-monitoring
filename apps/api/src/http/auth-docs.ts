import type {
  OperationObject,
  PathItemObject,
  ResponseObject,
  SchemaObject,
  TagObject,
} from "@nestjs/swagger";
import { AUTH_BASE_PATH, SERVED_AUTH_PATHS } from "../auth/auth";

// Better Auth answers sign-in and sign-out outside Nest, so Nestia never sees
// them. They are described here by hand, from real replies, and merged into
// the document when it is served. Better Auth's own OpenAPI plugin is not
// used: it lists many routes this API does not serve.

// OpenAPI 3.1 and later write "may be null" as a choice of types, as Nestia does.
const orNull = (schema: SchemaObject): SchemaObject => ({
  oneOf: [{ type: "null" }, schema],
});

export const SIGN_IN_TAG: TagObject = {
  name: "Sign in",
  description:
    "Start and end a session. The reply sets or clears the session cookie, which the browser then sends with every request.",
};

export const AUTH_SCHEMAS: Record<string, SchemaObject> = {
  ErrorBody: {
    type: "object",
    description: "The one shape every error from this API takes.",
    required: ["statusCode", "error", "message"],
    properties: {
      statusCode: { type: "integer", example: 403 },
      error: { type: "string", example: "Forbidden" },
      message: {
        type: "string",
        example: "Changes are accepted only from the Prudent web app.",
      },
      fields: {
        type: "array",
        description:
          "Present when the request had fields that need correcting.",
        items: {
          type: "object",
          required: ["path", "message"],
          properties: {
            path: { type: "string", example: "investments.0.principalKobo" },
            message: { type: "string", example: "Enter an amount above zero." },
          },
        },
      },
    },
  },
  AuthError: {
    type: "object",
    description: "Better Auth's own error shape, used by sign-in only.",
    required: ["message"],
    properties: {
      message: { type: "string", example: "Invalid email or password" },
      code: { type: "string", example: "INVALID_EMAIL_OR_PASSWORD" },
    },
  },
  SignInReply: {
    type: "object",
    required: ["redirect", "token", "user"],
    properties: {
      redirect: { type: "boolean", example: false },
      token: {
        type: "string",
        description:
          "The session token, also set as the HttpOnly cookie. Without the signature the cookie carries, it signs no one in.",
      },
      user: {
        type: "object",
        required: [
          "id",
          "name",
          "email",
          "emailVerified",
          "image",
          "createdAt",
          "updatedAt",
          "role",
          "organisationId",
          "organisationKind",
        ],
        properties: {
          id: { type: "string", format: "uuid" },
          name: { type: "string", example: "Tolu Bello" },
          email: {
            type: "string",
            format: "email",
            example: "analyst@prudent.example",
          },
          emailVerified: { type: "boolean" },
          image: orNull({ type: "string" }),
          createdAt: { type: "string", format: "date-time" },
          updatedAt: { type: "string", format: "date-time" },
          role: {
            type: "string",
            enum: [
              "prudent_analyst",
              "prudent_verifier",
              "investor",
              "investee",
            ],
          },
          organisationId: orNull({ type: "string", format: "uuid" }),
          organisationKind: orNull({
            type: "string",
            enum: ["investor", "investee"],
          }),
        },
      },
    },
  },
};

const json = (ref: string, description: string): ResponseObject => ({
  description,
  content: {
    "application/json": { schema: { $ref: `#/components/schemas/${ref}` } },
  },
});

const notFromWebApp = json(
  "ErrorBody",
  "The request did not come from the web app's address (Origin).",
);

const signIn: OperationObject = {
  tags: [SIGN_IN_TAG.name],
  summary: "Signs in with an email and password, open to anyone",
  description:
    "Sets the session cookie on success. Limited to 10 attempts a minute per address; the 11th answers 429 until the minute is up.",
  operationId: "signIn",
  requestBody: {
    required: true,
    content: {
      "application/json": {
        schema: {
          type: "object",
          required: ["email", "password"],
          properties: {
            email: {
              type: "string",
              format: "email",
              example: "analyst@prudent.example",
            },
            password: { type: "string", example: "your-password" },
          },
        },
      },
    },
  },
  responses: {
    "200": json("SignInReply", "Signed in. The reply sets the session cookie."),
    "400": json("AuthError", "The email or password is missing or malformed."),
    "401": json("AuthError", "The email or password is wrong."),
    "403": notFromWebApp,
    "429": {
      description:
        "Too many attempts from this address in a minute. X-Retry-After says how many seconds to wait.",
      headers: { "X-Retry-After": { schema: { type: "integer" } } },
      content: {
        "application/json": {
          schema: {
            type: "object",
            required: ["message"],
            properties: {
              message: {
                type: "string",
                example: "Too many requests. Please try again later.",
              },
            },
          },
        },
      },
    },
  },
};

const signOut: OperationObject = {
  tags: [SIGN_IN_TAG.name],
  summary: "Signs out and ends the session, for anyone",
  description:
    "Clears the session cookie and deletes the session, so it cannot be used again. Answers the same when no one is signed in.",
  operationId: "signOut",
  responses: {
    "200": {
      description: "Signed out. The reply clears the session cookie.",
      content: {
        "application/json": {
          schema: {
            type: "object",
            required: ["success"],
            properties: { success: { type: "boolean", example: true } },
          },
        },
      },
    },
    "403": notFromWebApp,
  },
};

// Keyed by the served paths, so adding one to SERVED_AUTH_PATHS without
// describing it fails the typecheck.
const operations: Record<(typeof SERVED_AUTH_PATHS)[number], OperationObject> =
  { "/sign-in/email": signIn, "/sign-out": signOut };

export const AUTH_PATHS: Record<string, PathItemObject> = Object.fromEntries(
  SERVED_AUTH_PATHS.map((path) => [
    `${AUTH_BASE_PATH}${path}`,
    { post: operations[path] },
  ]),
);

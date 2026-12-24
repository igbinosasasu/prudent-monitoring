export { HttpError, type IConnection } from "@nestia/fetcher";
export { connection } from "./connection";
// The generated tree mirrors the URL, so the "api" global prefix is one level of
// nesting. Re-exported from below it, routes read as api.health.read(connection).
export * as api from "./generated/functional/api";

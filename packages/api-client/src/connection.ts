import type { IConnection } from "@nestia/fetcher";

// The web app rewrites /api/* to the API, so in the browser the API is the page's
// own origin and the session cookie is first-party. On the server there is no
// origin to read, so requests go straight to the API with API_URL.
function host(): string {
  if (typeof window !== "undefined") {
    return window.location.origin;
  }
  return process.env.API_URL ?? "http://localhost:3001";
}

export const connection: IConnection = {
  get host(): string {
    return host();
  },
  options: { credentials: "include" },
};

import { api, HttpError, type IConnection } from "@prudent/api-client";
import { SIDEBAR_COOKIE } from "@prudent/ui/lib/sidebar";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { portalFor, type CurrentUser, type Portal } from "./portals";

// Server components call the API directly, so they forward the visitor's
// cookie themselves; the browser is not in the loop to send it.
async function serverConnection(): Promise<IConnection> {
  const cookieHeader = (await cookies()).toString();
  return {
    host: process.env.API_URL ?? "http://localhost:3001",
    headers: { cookie: cookieHeader },
  };
}

/** The signed-in person, or null when there is no valid session. */
export async function readCurrentUser(): Promise<CurrentUser | null> {
  try {
    return await api.me.read(await serverConnection());
  } catch (error) {
    if (error instanceof HttpError && error.status === 401) return null;
    throw error;
  }
}

/**
 * Checks the session before a portal renders. No session goes to sign-in, and
 * someone in the wrong portal is sent to their own. The API still checks
 * every request; this only decides what to render.
 */
export async function requirePortal(portal: Portal): Promise<CurrentUser> {
  const user = await readCurrentUser();
  if (!user) redirect("/login");
  const own = portalFor(user.role);
  if (own !== portal) redirect(`/${own}`);
  return user;
}

/** The sidebar as the person left it, so the first paint matches. */
export async function sidebarCollapsed(): Promise<boolean> {
  return (await cookies()).get(SIDEBAR_COOKIE)?.value === "collapsed";
}

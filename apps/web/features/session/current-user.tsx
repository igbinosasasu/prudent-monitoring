"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { CurrentUser } from "./portals";

const CurrentUserContext = createContext<CurrentUser | null>(null);

/** The signed-in person, read once by the portal's layout on the server. */
export function CurrentUserProvider({
  user,
  children,
}: {
  user: CurrentUser;
  children: ReactNode;
}) {
  return (
    <CurrentUserContext.Provider value={user}>
      {children}
    </CurrentUserContext.Provider>
  );
}

/**
 * Who is signed in, to decide what to offer. The API still checks every
 * request; this only spares a person a button that would be refused.
 */
export function useCurrentUser(): CurrentUser {
  const user = useContext(CurrentUserContext);
  if (!user) throw new Error("useCurrentUser outside a portal");
  return user;
}

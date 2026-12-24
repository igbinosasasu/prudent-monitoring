"use client";

import { AppShell, NavItem } from "@prudent/ui/components/app-shell";
import { Button } from "@prudent/ui/components/button";
import { ThemeSwitch } from "@prudent/ui/components/theme-switch";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { signOut } from "./auth-requests";
import { ROLE_LABELS, type CurrentUser, type Portal } from "./portals";

export function PortalShell({
  portal,
  user,
  children,
}: {
  portal: Portal;
  user: CurrentUser;
  children: ReactNode;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [signOutFailed, setSignOutFailed] = useState(false);

  async function handleSignOut() {
    setSignOutFailed(false);
    try {
      await signOut();
      // The next person on this tab must not see this person's data.
      queryClient.clear();
      router.replace("/login");
      router.refresh();
    } catch {
      setSignOutFailed(true);
    }
  }

  return (
    <AppShell
      productName="Prudent"
      navigation={
        <NavItem current render={<Link href={`/${portal}`} />}>
          Transactions
        </NavItem>
      }
      footer={
        <div className="flex flex-col gap-4">
          <div className="flex flex-col">
            <span className="text-label">{user.name}</span>
            <span className="text-caption text-muted-foreground">
              {user.organisationName ?? ROLE_LABELS[user.role]}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <ThemeSwitch />
            <Button variant="quiet" onClick={handleSignOut}>
              Sign out
            </Button>
          </div>
          {signOutFailed && (
            <p className="text-caption text-destructive" role="alert">
              Sign-out failed. Try again.
            </p>
          )}
        </div>
      }
    >
      {children}
    </AppShell>
  );
}

import type { ReactNode } from "react";
import { PortalShell } from "@/features/session/portal-shell";
import { requirePortal } from "@/features/session/session";

export default async function InvesteeLayout({
  children,
}: {
  children: ReactNode;
}) {
  const user = await requirePortal("investee");
  return (
    <PortalShell portal="investee" user={user}>
      {children}
    </PortalShell>
  );
}

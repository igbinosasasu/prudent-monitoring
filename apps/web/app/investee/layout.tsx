import type { ReactNode } from "react";
import { PortalShell } from "@/features/session/portal-shell";
import { requirePortal, sidebarCollapsed } from "@/features/session/session";

export default async function InvesteeLayout({
  children,
}: {
  children: ReactNode;
}) {
  const user = await requirePortal("investee");
  return (
    <PortalShell
      portal="investee"
      user={user}
      sidebarCollapsed={await sidebarCollapsed()}
    >
      {children}
    </PortalShell>
  );
}

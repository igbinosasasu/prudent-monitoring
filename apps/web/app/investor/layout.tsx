import type { ReactNode } from "react";
import { PortalShell } from "@/features/session/portal-shell";
import { requirePortal, sidebarCollapsed } from "@/features/session/session";

export default async function InvestorLayout({
  children,
}: {
  children: ReactNode;
}) {
  const user = await requirePortal("investor");
  return (
    <PortalShell
      portal="investor"
      user={user}
      sidebarCollapsed={await sidebarCollapsed()}
    >
      {children}
    </PortalShell>
  );
}

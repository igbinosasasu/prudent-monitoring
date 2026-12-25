import type { ReactNode } from "react";
import { PortalShell } from "@/features/session/portal-shell";
import { requirePortal, sidebarCollapsed } from "@/features/session/session";

export default async function PrudentLayout({
  children,
}: {
  children: ReactNode;
}) {
  const user = await requirePortal("prudent");
  return (
    <PortalShell
      portal="prudent"
      user={user}
      sidebarCollapsed={await sidebarCollapsed()}
    >
      {children}
    </PortalShell>
  );
}

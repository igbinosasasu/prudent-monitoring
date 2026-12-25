"use client";

import {
  AppShell,
  Hint,
  NavItem,
  useSidebarCollapsed,
} from "@prudent/ui/components/app-shell";
import { Button } from "@prudent/ui/components/button";
import { Logo, LogoMark } from "@prudent/ui/components/logo";
import { ThemeSwitch } from "@prudent/ui/components/theme-switch";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeftRight,
  Factory,
  History,
  KeyRound,
  Landmark,
  LayoutDashboard,
  LogOut,
  TrendingUp,
  TriangleAlert,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useOpenAlertCount } from "@/features/risks/risks-queries";
import { signOut } from "./auth-requests";
import { CurrentUserProvider } from "./current-user";
import { ROLE_LABELS, type CurrentUser, type Portal } from "./portals";

type NavLink = {
  href: string;
  label: string;
  icon: ReactNode;
  /** Pages below these paths also mark the item current. */
  covers: readonly string[];
};

// Only pages that exist are listed.
function navigationFor(portal: Portal): NavLink[] {
  const alerts: NavLink = {
    href: `/${portal}/alerts`,
    label: "Alerts",
    icon: <TriangleAlert />,
    covers: [],
  };
  const prices: NavLink = {
    href: `/${portal}/prices`,
    label: "Prices",
    icon: <TrendingUp />,
    covers: [],
  };
  if (portal !== "prudent") {
    return [
      {
        href: `/${portal}`,
        label: portal === "investor" ? "Portfolio" : "Overview",
        icon: <LayoutDashboard />,
        covers: [`/${portal}/transactions`],
      },
      alerts,
      prices,
      ...(portal === "investee"
        ? [
            {
              href: "/investee/access",
              label: "Access",
              icon: <KeyRound />,
              covers: [],
            },
          ]
        : []),
    ];
  }
  return [
    {
      href: "/prudent",
      label: "Overview",
      icon: <LayoutDashboard />,
      covers: [],
    },
    {
      href: "/prudent/transactions",
      label: "Transactions",
      icon: <ArrowLeftRight />,
      covers: ["/prudent/transactions"],
    },
    alerts,
    prices,
    {
      href: "/prudent/activity",
      label: "Activity",
      icon: <History />,
      covers: [],
    },
    {
      href: "/prudent/investees",
      label: "Investees",
      icon: <Factory />,
      covers: ["/prudent/investees"],
    },
    {
      href: "/prudent/investors",
      label: "Investors",
      icon: <Landmark />,
      covers: ["/prudent/investors"],
    },
  ];
}

function isCurrent(link: NavLink, pathname: string): boolean {
  return (
    pathname === link.href ||
    link.covers.some((prefix) => pathname.startsWith(`${prefix}/`))
  );
}

export function PortalShell({
  portal,
  user,
  sidebarCollapsed,
  children,
}: {
  portal: Portal;
  user: CurrentUser;
  sidebarCollapsed: boolean;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const openAlerts = useOpenAlertCount().data?.open ?? 0;

  return (
    <AppShell
      productName="Prudent Monitoring"
      logo={<Logo />}
      mark={<LogoMark />}
      initialCollapsed={sidebarCollapsed}
      navigation={navigationFor(portal).map((link) => (
        <NavItem
          key={link.href}
          icon={link.icon}
          label={link.label}
          current={isCurrent(link, pathname)}
          count={
            link.href === `/${portal}/alerts`
              ? { value: openAlerts, words: `${openAlerts} open` }
              : undefined
          }
          render={<Link href={link.href} />}
        />
      ))}
      footer={<SessionFooter user={user} />}
    >
      <CurrentUserProvider user={user}>{children}</CurrentUserProvider>
    </AppShell>
  );
}

function SessionFooter({ user }: { user: CurrentUser }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const collapsed = useSidebarCollapsed();
  const [signOutFailed, setSignOutFailed] = useState(false);
  const organisation = user.organisationName ?? ROLE_LABELS[user.role];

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

  const failure = signOutFailed && (
    <p className="text-caption text-destructive" role="alert">
      Sign-out failed. Try again.
    </p>
  );

  if (collapsed) {
    return (
      <div className="flex flex-col items-center gap-3">
        <Hint label={`${user.name}, ${organisation}`}>
          <span
            tabIndex={0}
            className="flex size-10 items-center justify-center rounded-full bg-secondary text-label outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {initials(user.name)}
          </span>
        </Hint>
        <ThemeSwitch compact />
        <Hint label="Sign out">
          <Button
            variant="quiet"
            aria-label="Sign out"
            className="size-10 px-0"
            onClick={handleSignOut}
          >
            <LogOut aria-hidden className="size-[18px]" />
          </Button>
        </Hint>
        {failure}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col">
        <span className="text-label">{user.name}</span>
        <span className="text-caption text-muted-foreground">
          {organisation}
        </span>
      </div>
      <div className="flex items-center justify-between gap-2">
        <ThemeSwitch />
        <Button variant="quiet" onClick={handleSignOut}>
          <LogOut aria-hidden className="size-4" />
          Sign out
        </Button>
      </div>
      {failure}
    </div>
  );
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

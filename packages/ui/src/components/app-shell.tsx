"use client";

import { Drawer } from "@base-ui/react/drawer";
import { Tooltip } from "@base-ui/react/tooltip";
import { useRender } from "@base-ui/react/use-render";
import { ChevronLeft, Menu, X } from "lucide-react";
import {
  createContext,
  useContext,
  useState,
  type ComponentProps,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
} from "react";
import { SIDEBAR_COOKIE } from "../lib/sidebar";
import { cn } from "../lib/utils";

function storeCollapsed(collapsed: boolean) {
  document.cookie = `${SIDEBAR_COOKIE}=${collapsed ? "collapsed" : "open"}; path=/; max-age=31536000; samesite=lax`;
}

const SidebarCollapsedContext = createContext(false);

/** True while the desktop sidebar shows icons only. Never true in the drawer. */
export function useSidebarCollapsed(): boolean {
  return useContext(SidebarCollapsedContext);
}

type AppShellProps = {
  /** The full logo with the product name. */
  logo: ReactNode;
  /** The logo alone, shown while the sidebar is collapsed. */
  mark: ReactNode;
  productName: string;
  /** From the cookie, so the server renders the sidebar as it was left. */
  initialCollapsed: boolean;
  navigation: ReactNode;
  footer: ReactNode;
  children: ReactNode;
};

export function AppShell({
  logo,
  mark,
  productName,
  initialCollapsed,
  navigation,
  footer,
  children,
}: AppShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  function toggleCollapsed() {
    storeCollapsed(!collapsed);
    setCollapsed(!collapsed);
  }

  // The drawer stays open across a same-page link, so any link inside it closes it.
  function closeOnLink(event: MouseEvent) {
    if (event.target instanceof Element && event.target.closest("a")) {
      setDrawerOpen(false);
    }
  }

  return (
    <Tooltip.Provider delay={300}>
      <div
        className={cn(
          "min-h-dvh transition-[grid-template-columns] duration-200 ease-out lg:grid",
          collapsed ? "lg:grid-cols-[5rem_1fr]" : "lg:grid-cols-[15rem_1fr]",
        )}
      >
        <aside className="group/sidebar sticky top-0 z-20 hidden h-dvh flex-col border-r bg-card shadow-card lg:flex">
          <SidebarCollapsedContext.Provider value={collapsed}>
            <SidebarContent
              logo={collapsed ? mark : logo}
              productLabel={productName}
              footer={footer}
            >
              {navigation}
            </SidebarContent>
          </SidebarCollapsedContext.Provider>
          <CollapseEdge collapsed={collapsed} onToggle={toggleCollapsed} />
        </aside>

        <div className="flex min-w-0 flex-col">
          {/* The drawer's root holds only the phone header and the drawer.
              Wrapped around the page, it would make every dialog in the page
              a nested one, and Base UI draws no backdrop for those. */}
          <Drawer.Root
            swipeDirection="left"
            open={drawerOpen}
            onOpenChange={setDrawerOpen}
          >
            <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-card px-2 lg:hidden">
              <Drawer.Trigger
                aria-label="Open navigation"
                className="inline-flex size-10 items-center justify-center rounded-full hover:bg-secondary pointer-coarse:size-11"
              >
                <Menu aria-hidden className="size-5" />
              </Drawer.Trigger>
              {logo}
            </header>
            <Drawer.Portal>
              <Drawer.Backdrop className="fixed inset-0 z-40 bg-scrim backdrop-blur-sm transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0 lg:hidden" />
              <Drawer.Viewport className="lg:hidden">
                <Drawer.Popup className="fixed inset-y-0 left-0 z-50 flex w-72 translate-x-(--drawer-swipe-movement-x) flex-col rounded-r-card bg-card shadow-raised transition-transform duration-200 ease-out data-ending-style:-translate-x-full data-starting-style:-translate-x-full data-swiping:duration-0">
                  <Drawer.Content
                    className="flex h-full flex-col"
                    onClick={closeOnLink}
                  >
                    <Drawer.Title className="sr-only">Navigation</Drawer.Title>
                    <Drawer.Close
                      aria-label="Close navigation"
                      className="absolute top-2 right-2 inline-flex size-10 items-center justify-center rounded-full hover:bg-secondary pointer-coarse:size-11"
                    >
                      <X aria-hidden className="size-5" />
                    </Drawer.Close>
                    <SidebarContent
                      logo={logo}
                      productLabel={productName}
                      footer={footer}
                    >
                      {navigation}
                    </SidebarContent>
                  </Drawer.Content>
                </Drawer.Popup>
              </Drawer.Viewport>
            </Drawer.Portal>
          </Drawer.Root>
          <main className="mx-auto w-full max-w-content px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
            {children}
          </main>
        </div>
      </div>
    </Tooltip.Provider>
  );
}

/**
 * The whole right edge of the sidebar is the control, so it can be clicked
 * anywhere along its height. A hairline and a round chevron appear on hover or
 * keyboard focus to show it is there.
 */
function CollapseEdge({
  collapsed,
  onToggle,
}: {
  collapsed: boolean;
  onToggle: () => void;
}) {
  const label = collapsed ? "Expand sidebar" : "Collapse sidebar";
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={label}
      aria-expanded={!collapsed}
      title={label}
      className="group/edge absolute inset-y-0 -right-2 z-10 flex w-4 cursor-pointer justify-center outline-none"
    >
      <span
        aria-hidden
        className="h-full w-px bg-transparent transition-colors duration-150 group-hover/edge:bg-border group-focus-visible/edge:bg-ring"
      />
      <span
        aria-hidden
        className="absolute top-5 flex size-6 items-center justify-center rounded-full bg-card text-muted-foreground opacity-0 shadow-card transition-opacity duration-150 group-hover/edge:opacity-100 group-hover/sidebar:opacity-100 group-focus-visible/edge:opacity-100 group-focus-visible/edge:ring-2 group-focus-visible/edge:ring-ring"
      >
        <ChevronLeft
          className={cn(
            "size-3.5 transition-transform duration-200",
            collapsed && "rotate-180",
          )}
        />
      </span>
    </button>
  );
}

function SidebarContent({
  logo,
  productLabel,
  footer,
  children,
}: {
  logo: ReactNode;
  productLabel: string;
  footer: ReactNode;
  children: ReactNode;
}) {
  const collapsed = useSidebarCollapsed();
  return (
    <>
      <div
        aria-label={productLabel}
        className={cn(
          "flex h-16 shrink-0 items-center",
          collapsed ? "justify-center" : "px-5",
        )}
      >
        {logo}
      </div>
      <nav
        aria-label="Main"
        className={cn(
          "flex flex-1 flex-col gap-0.5 overflow-y-auto py-1",
          collapsed ? "items-center px-2" : "px-3",
        )}
      >
        {children}
      </nav>
      <div
        className={cn(
          "shrink-0 py-5",
          collapsed ? "flex justify-center px-2" : "px-6",
        )}
      >
        {footer}
      </div>
    </>
  );
}

/** A label shown beside its trigger on hover and focus, for icon-only controls. */
export function Hint({
  label,
  side = "right",
  children,
}: {
  label: string;
  side?: "right" | "top";
  children: ReactElement;
}) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger render={children} />
      <Tooltip.Portal>
        <Tooltip.Positioner side={side} sideOffset={10}>
          <Tooltip.Popup className="rounded-full bg-foreground px-3 py-1.5 text-caption text-background shadow-raised">
            {label}
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

type NavItemProps = Omit<ComponentProps<"a">, "children"> & {
  icon: ReactNode;
  label: string;
  current?: boolean;
  /** A number beside the label, such as open alerts; nothing when zero. */
  count?: { value: number; words: string };
  render?: useRender.RenderProp;
};

// `render` takes a framework link, for example Next's Link, so client navigation
// works without the shell knowing which framework hosts it. Collapsed, the item
// is its icon alone, with the label for screen readers and in a hint.
export function NavItem({
  icon,
  label,
  current = false,
  count,
  render,
  className,
  ...props
}: NavItemProps) {
  const collapsed = useSidebarCollapsed();
  const shown = count && count.value > 0 ? count : null;
  // The number is said once, in words, whether the sidebar is open or not.
  const named = shown ? `${label}, ${shown.words}` : label;
  const item = useRender({
    render,
    defaultTagName: "a",
    props: {
      "aria-current": current ? "page" : undefined,
      "aria-label": collapsed || shown ? named : undefined,
      ...props,
      className: cn(
        "relative flex h-10 items-center gap-3 rounded-full text-label text-muted-foreground transition-colors duration-150 hover:bg-secondary hover:text-foreground pointer-coarse:h-11 [&_svg]:size-[18px] [&_svg]:shrink-0",
        collapsed ? "w-10 justify-center" : "px-3",
        current && "bg-brand-muted text-brand hover:bg-brand-muted",
        className,
      ),
      children: (
        <>
          <span aria-hidden className="contents">
            {icon}
          </span>
          {!collapsed && <span className="truncate">{label}</span>}
          {shown &&
            (collapsed ? (
              <span
                aria-hidden
                className="absolute top-1.5 right-1.5 size-2 rounded-full bg-destructive"
              />
            ) : (
              <span
                aria-hidden
                className="ml-auto rounded-full bg-secondary px-2 text-caption text-foreground tabular-nums"
              >
                {shown.value}
              </span>
            ))}
        </>
      ),
    },
  });
  return collapsed ? <Hint label={named}>{item}</Hint> : item;
}

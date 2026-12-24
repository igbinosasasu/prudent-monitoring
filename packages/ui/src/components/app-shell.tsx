"use client";

import { Drawer } from "@base-ui/react/drawer";
import { useRender } from "@base-ui/react/use-render";
import { Menu, X } from "lucide-react";
import {
  useState,
  type ComponentProps,
  type MouseEvent,
  type ReactNode,
} from "react";
import { cn } from "../lib/utils";

type AppShellProps = {
  productName: string;
  navigation: ReactNode;
  footer: ReactNode;
  children: ReactNode;
};

export function AppShell({
  productName,
  navigation,
  footer,
  children,
}: AppShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  // The drawer stays open across a same-page link, so any link inside it closes it.
  function closeOnLink(event: MouseEvent) {
    if (event.target instanceof Element && event.target.closest("a")) {
      setDrawerOpen(false);
    }
  }

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_1fr]">
      <aside className="sticky top-0 hidden h-dvh flex-col lg:flex">
        <SidebarContent productName={productName} footer={footer}>
          {navigation}
        </SidebarContent>
      </aside>

      <Drawer.Root
        swipeDirection="left"
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
      >
        <div className="flex min-w-0 flex-col">
          <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background px-2 lg:hidden">
            <Drawer.Trigger
              aria-label="Open navigation"
              className="inline-flex size-10 items-center justify-center rounded-full hover:bg-secondary pointer-coarse:size-11"
            >
              <Menu aria-hidden className="size-5" />
            </Drawer.Trigger>
            <span className="text-section-title">{productName}</span>
          </header>
          <main className="mx-auto w-full max-w-content px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
            {children}
          </main>
        </div>

        <Drawer.Portal>
          <Drawer.Backdrop className="fixed inset-0 z-40 bg-foreground/20 transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0 lg:hidden" />
          <Drawer.Viewport className="lg:hidden">
            <Drawer.Popup className="fixed inset-y-0 left-0 z-50 flex w-64 translate-x-(--drawer-swipe-movement-x) flex-col rounded-r-card bg-background shadow-raised transition-transform duration-200 ease-out data-ending-style:-translate-x-full data-starting-style:-translate-x-full data-swiping:duration-0">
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
                <SidebarContent productName={productName} footer={footer}>
                  {navigation}
                </SidebarContent>
              </Drawer.Content>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>
    </div>
  );
}

function SidebarContent({
  productName,
  footer,
  children,
}: {
  productName: string;
  footer: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      <div className="flex h-16 shrink-0 items-center px-6 text-section-title">
        {productName}
      </div>
      <nav
        aria-label="Main"
        className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-3 py-1"
      >
        {children}
      </nav>
      <div className="shrink-0 px-6 py-5">{footer}</div>
    </>
  );
}

type NavItemProps = ComponentProps<"a"> & {
  current?: boolean;
  render?: useRender.RenderProp;
};

// `render` takes a framework link, for example Next's Link, so client navigation
// works without the shell knowing which framework hosts it.
export function NavItem({
  current = false,
  render,
  className,
  ...props
}: NavItemProps) {
  return useRender({
    render,
    defaultTagName: "a",
    props: {
      "aria-current": current ? "page" : undefined,
      ...props,
      className: cn(
        "flex h-10 items-center rounded-full px-3 text-label text-muted-foreground transition-colors duration-150 hover:bg-secondary hover:text-foreground pointer-coarse:h-11",
        current && "bg-thumb text-foreground shadow-card hover:bg-thumb",
        className,
      ),
    },
  });
}

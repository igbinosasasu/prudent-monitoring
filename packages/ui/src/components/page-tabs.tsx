"use client";

import { useRender } from "@base-ui/react/use-render";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "../lib/utils";

export function PageTabs({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <nav
      aria-label={label}
      className="-mx-4 flex [scrollbar-width:none] gap-6 overflow-x-auto border-b px-4 sm:mx-0 sm:px-0"
    >
      {children}
    </nav>
  );
}

type PageTabProps = ComponentProps<"a"> & {
  current: boolean;
  render?: useRender.RenderProp;
};

// Tabs are links, so each one has its own address and the back button works.
export function PageTab({
  current,
  render,
  className,
  ...props
}: PageTabProps) {
  return useRender({
    render,
    defaultTagName: "a",
    props: {
      "aria-current": current ? "page" : undefined,
      ...props,
      className: cn(
        "-mb-px flex h-10 items-center border-b-2 text-label whitespace-nowrap transition-colors duration-150 pointer-coarse:h-11",
        current
          ? "border-brand text-brand"
          : "border-transparent text-muted-foreground hover:text-foreground",
        className,
      ),
    },
  });
}

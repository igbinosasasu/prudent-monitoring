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
    <nav aria-label={label} className="flex gap-6 border-b">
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
          ? "border-foreground text-foreground"
          : "border-transparent text-muted-foreground hover:text-foreground",
        className,
      ),
    },
  });
}

"use client";

import { useRender } from "@base-ui/react/use-render";
import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "../lib/utils";

const buttonVariants = cva(
  "inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full px-5 text-label whitespace-nowrap transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-40 pointer-coarse:h-11",
  {
    variants: {
      variant: {
        primary:
          "bg-primary text-primary-foreground hover:not-disabled:bg-primary/85",
        secondary:
          "bg-secondary text-foreground hover:not-disabled:bg-secondary-hover",
        quiet:
          "px-3 text-muted-foreground hover:not-disabled:bg-secondary hover:not-disabled:text-foreground",
        // Tinted rather than solid, so a destructive action never outshouts the
        // one primary action on the page.
        destructive:
          "bg-destructive-muted text-destructive hover:not-disabled:bg-destructive hover:not-disabled:text-card",
      },
    },
    defaultVariants: {
      variant: "primary",
    },
  },
);

type ButtonProps = ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    render?: useRender.RenderProp;
  };

// `render` lets the same styles sit on a link, for example a Next Link, without a
// second component.
export function Button({ className, variant, render, ...props }: ButtonProps) {
  return useRender({
    render,
    defaultTagName: "button",
    props: {
      type: render ? undefined : "button",
      ...props,
      className: cn(buttonVariants({ variant }), className),
    },
  });
}

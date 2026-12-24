"use client";

import { Tooltip } from "@base-ui/react/tooltip";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";

const subscribeToNothing = () => () => {};

// The server cannot know the stored theme, so the switch states it only after
// hydration; stating it earlier makes the server and client HTML disagree. The
// thumb needs no such wait: its position comes from the `dark` class, which
// next-themes sets before first paint.
// `compact` is the collapsed sidebar's form: one round button showing the
// current theme, with the same switch semantics and shortcut.
export function ThemeSwitch({ compact = false }: { compact?: boolean }) {
  const { resolvedTheme, setTheme } = useTheme();
  const hydrated = useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false,
  );
  const isDark = resolvedTheme === "dark";

  if (compact) {
    return (
      <Tooltip.Root>
        <Tooltip.Trigger
          render={
            <button
              type="button"
              role="switch"
              aria-checked={hydrated ? isDark : undefined}
              aria-label="Switch between light and dark theme"
              onClick={() => setTheme(isDark ? "light" : "dark")}
              className="inline-flex size-10 items-center justify-center rounded-full text-muted-foreground transition-colors duration-150 hover:bg-secondary hover:text-foreground pointer-coarse:size-11"
            />
          }
        >
          <Sun aria-hidden className="size-[18px] dark:hidden" />
          <Moon aria-hidden className="hidden size-[18px] dark:block" />
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Positioner side="right" sideOffset={10}>
            <Tooltip.Popup className="rounded-full bg-primary px-3 py-1.5 text-caption text-primary-foreground shadow-raised">
              Toggle theme (D)
            </Tooltip.Popup>
          </Tooltip.Positioner>
        </Tooltip.Portal>
      </Tooltip.Root>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <Tooltip.Root>
        <Tooltip.Trigger
          render={
            <button
              type="button"
              role="switch"
              aria-checked={hydrated ? isDark : undefined}
              aria-label="Switch between light and dark theme"
              onClick={() => setTheme(isDark ? "light" : "dark")}
              className="relative inline-flex h-8 w-16 shrink-0 rounded-full bg-secondary"
            />
          }
        >
          <span
            aria-hidden
            className="absolute top-[3px] left-[3px] size-[26px] rounded-full bg-thumb shadow-card transition-transform duration-160 ease-out dark:translate-x-8"
          />
          <Sun
            aria-hidden
            className="absolute top-2 left-2 size-4 text-foreground dark:text-muted-foreground"
          />
          <Moon
            aria-hidden
            className="absolute top-2 right-2 size-4 text-muted-foreground dark:text-foreground"
          />
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Positioner sideOffset={8}>
            <Tooltip.Popup className="rounded-full bg-primary px-3 py-1.5 text-caption text-primary-foreground shadow-raised">
              Toggle theme (D)
            </Tooltip.Popup>
          </Tooltip.Positioner>
        </Tooltip.Portal>
      </Tooltip.Root>
      <kbd className="hidden h-6 min-w-6 items-center justify-center rounded-md bg-secondary px-1.5 font-sans text-caption text-muted-foreground lg:inline-flex">
        D
      </kbd>
    </div>
  );
}

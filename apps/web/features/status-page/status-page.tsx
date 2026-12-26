"use client";

import { Button } from "@prudent/ui/components/button";
import { Card } from "@prudent/ui/components/card";
import { Logo } from "@prudent/ui/components/logo";
import { ThemeSwitch } from "@prudent/ui/components/theme-switch";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

/**
 * A whole page for when the app cannot show what was asked for, laid out like
 * the sign-in page so it still feels like Prudent Monitoring.
 */
export function StatusPage({
  code,
  title,
  description,
  actions,
  reference,
  themeSwitch = true,
}: {
  code: string;
  title: string;
  description: string;
  actions: ReactNode;
  reference?: string;
  /** Off where the theme provider is not mounted, as in global-error. */
  themeSwitch?: boolean;
}) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-4 py-12">
      <div className="flex items-center justify-between">
        <Logo />
        {themeSwitch && <ThemeSwitch />}
      </div>
      <Card>
        <div className="flex flex-col items-start gap-4">
          <p className="text-headline text-muted-foreground tabular-nums">
            {code}
          </p>
          <div className="flex flex-col gap-1">
            <h1 className="text-page-title">{title}</h1>
            <p className="text-body text-muted-foreground">{description}</p>
          </div>
          <div className="flex flex-wrap gap-3">{actions}</div>
          {reference && (
            // The digest matches the server log, so a reported problem can be found.
            <p className="text-caption text-muted-foreground">
              Reference <span className="select-all">{reference}</span>
            </p>
          )}
        </div>
      </Card>
    </main>
  );
}

export function GoBackButton() {
  const router = useRouter();
  return (
    <Button variant="secondary" onClick={() => router.back()}>
      Go back
    </Button>
  );
}

/** Only server errors carry a digest; a value thrown in the browser may not be an Error. */
export function errorReference(error: unknown): string | undefined {
  if (!(error instanceof Error) || !("digest" in error)) return undefined;
  return typeof error.digest === "string" ? error.digest : undefined;
}

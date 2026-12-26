"use client";

import { Button } from "@prudent/ui/components/button";
import { useEffect } from "react";
import { errorReference, StatusPage } from "@/features/status-page/status-page";
import { appFont } from "./fonts";
import "./globals.css";

// Replaces the root layout when the layout itself fails, so it brings its own
// document, styles and font. The theme provider is gone with the layout, so
// this page is always light, the default for a new visitor.
export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en" className={appFont.variable}>
      <body>
        <title>Something went wrong | Prudent Monitoring</title>
        <StatusPage
          code="Error"
          title="Prudent Monitoring could not load"
          description="Something failed before the page could start. Try again in a moment."
          reference={errorReference(error)}
          themeSwitch={false}
          actions={<Button onClick={retry}>Try again</Button>}
        />
      </body>
    </html>
  );
}

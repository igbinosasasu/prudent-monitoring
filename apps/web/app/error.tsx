"use client";

import { Button } from "@prudent/ui/components/button";
import Link from "next/link";
import { useEffect } from "react";
import { errorReference, StatusPage } from "@/features/status-page/status-page";

export default function ErrorPage({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  // A server error is already in the API or Next log; one thrown in the
  // browser is not, so it goes to the console rather than vanishing.
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <>
      <title>Something went wrong | Prudent Monitoring</title>
      <StatusPage
        code="Error"
        title="Something went wrong"
        description="This page could not be shown. Try again, or go back to your portal."
        reference={errorReference(error)}
        actions={
          <>
            <Button onClick={retry}>Try again</Button>
            <Button variant="secondary" render={<Link href="/" />}>
              Go to your portal
            </Button>
          </>
        }
      />
    </>
  );
}

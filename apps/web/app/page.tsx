"use client";

import { api } from "@prudent/api-client";
import { Badge } from "@prudent/ui/components/badge";
import { Button } from "@prudent/ui/components/button";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@prudent/ui/components/card";
import { ErrorState } from "@prudent/ui/components/error-state";
import { Skeleton } from "@prudent/ui/components/skeleton";
import { useHealth } from "@/features/health/health-queries";

export default function HomePage() {
  const health = useHealth();

  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center px-4 py-16">
      <Card>
        <CardHeader>
          <CardTitle>API health</CardTitle>
          <CardDescription>
            Read from {api.health.read.path()} on this site.
          </CardDescription>
        </CardHeader>
        {health.isPending ? (
          <Skeleton className="h-6 w-24 rounded-full" />
        ) : health.isError ? (
          <ErrorState
            title="The API is not answering"
            description="This site is up, but the API behind it did not respond. Check that the API is running, then try again."
            action={
              <Button variant="secondary" onClick={() => health.refetch()}>
                Try again
              </Button>
            }
          />
        ) : (
          <Badge variant="success">Running</Badge>
        )}
      </Card>
    </main>
  );
}

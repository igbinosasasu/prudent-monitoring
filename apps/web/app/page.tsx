"use client";

import { api } from "@prudent/api-client";
import { Badge } from "@prudent/ui/components/badge";
import { useHealth } from "@/features/health/health-queries";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@prudent/ui/components/card";

export default function HomePage() {
  const health = useHealth();

  return (
    <main className="mx-auto max-w-xl px-6 py-16">
      <Card>
        <CardHeader>
          <CardTitle>API health</CardTitle>
          <CardDescription>
            Read from {api.health.read.path()} on this origin
          </CardDescription>
        </CardHeader>
        <CardContent>
          {health.isPending ? (
            <Badge>Checking</Badge>
          ) : health.isError ? (
            <div className="space-y-2">
              <Badge variant="breach">Unreachable</Badge>
              <p className="text-sm text-muted-foreground">
                {health.error.message}
              </p>
            </div>
          ) : (
            <Badge variant="healthy">{health.data.status}</Badge>
          )}
        </CardContent>
      </Card>
    </main>
  );
}

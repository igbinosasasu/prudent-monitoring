"use client";

import { HttpError } from "@prudent/api-client";
import { ThemeProvider } from "@prudent/ui/components/theme-provider";
import { Toaster } from "@prudent/ui/components/toaster";
import {
  MutationCache,
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";

function isSignedOut(error: unknown): boolean {
  return error instanceof HttpError && error.status === 401;
}

export function Providers({
  nonce,
  children,
}: {
  nonce?: string;
  children: ReactNode;
}) {
  const router = useRouter();
  // Every API call goes through this client, so an ended or expired session is
  // handled here once: drop what the last person could see and go to sign-in.
  const [queryClient] = useState(() => {
    const client: QueryClient = new QueryClient({
      queryCache: new QueryCache({ onError: handleError }),
      mutationCache: new MutationCache({ onError: handleError }),
      defaultOptions: {
        queries: {
          // Retrying cannot bring a session back.
          retry: (failures, error) => !isSignedOut(error) && failures < 3,
        },
      },
    });
    function handleError(error: unknown) {
      if (!isSignedOut(error)) return;
      client.clear();
      router.replace("/login");
    }
    return client;
  });

  return (
    <ThemeProvider nonce={nonce}>
      <QueryClientProvider client={queryClient}>
        <Toaster>{children}</Toaster>
      </QueryClientProvider>
    </ThemeProvider>
  );
}

"use client";

import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { BrowseLocationProvider } from "@/features/location/browse-location-provider";
import { ToastProvider } from "@/components/ui/toast-provider";
import { RegisterServiceWorker } from "@/lib/pwa/register-service-worker";
import { ThemeProvider } from "@/lib/theme/theme-provider";
import { registerQueryClient } from "@/lib/query/query-client-events";

export function Providers({ children }: Readonly<{ children: ReactNode }>) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      })
  );

  useEffect(() => registerQueryClient(queryClient), [queryClient]);

  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <BrowseLocationProvider>
          <ToastProvider>
            <RegisterServiceWorker />
            {children}
          </ToastProvider>
        </BrowseLocationProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}

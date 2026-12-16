import type { QueryClient } from "@tanstack/react-query";

/**
 * Scope-safe QueryClient cache invalidation/clear registry.
 * Ensures switching merchant scope, role, or logging out never bleeds stale private cache.
 */
const registeredClients = new Set<QueryClient>();

export function registerQueryClient(client: QueryClient): () => void {
  registeredClients.add(client);
  return () => {
    registeredClients.delete(client);
  };
}

export function clearScopedQueryCache(): void {
  for (const client of registeredClients) {
    client.clear();
  }
}

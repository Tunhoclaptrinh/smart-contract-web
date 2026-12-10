import { useQuery } from "@tanstack/react-query";
import type { Entity } from "@scw/contracts";
import { platform } from "@/shared/api/platform";
import { useCurrentUser } from "@/shared/auth/session";
import { usePermission } from "@/shared/auth/Can";

/**
 * Display names of the accounts that appear as actors, read in one request. Without `users:read`,
 * or for an account that no longer exists, the id the API recorded is what is shown.
 */
export function useActorNames(ids: string[]) {
  const user = useCurrentUser();
  const mayRead = usePermission("users:read");
  const wanted = [...new Set(ids)].sort();
  const accounts = useQuery({
    queryKey: ["resource", "users", user.id, "actors", wanted],
    queryFn: () =>
      platform
        .resource<Entity>("users")
        .list({ limit: 100, filters: { id: wanted } }),
    enabled: mayRead && wanted.length > 0,
  });
  return (id: string): string => {
    const found = accounts.data?.items.find((account) => account.id === id);
    return found?.displayName ? String(found.displayName) : id;
  };
}

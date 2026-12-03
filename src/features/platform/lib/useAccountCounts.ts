import { useQuery } from "@tanstack/react-query";
import {
  getEffectiveMatrix,
  permissionMatrixKey,
} from "@/shared/api/permissions.api";
import { platform } from "@/shared/api/platform";
import { useCurrentUser } from "@/shared/auth/session";

interface Facets {
  facets?: Record<string, { value: string; count: number }[]>;
}

/**
 * Accounts per organization, from the facet counts of `/resources/users` (one request for the
 * whole table). The API counts only the accounts the caller may read, so with a narrower scope
 * than every organization the other rows have no number rather than a false zero.
 */
export function useAccountCounts(enabled: boolean) {
  const user = useCurrentUser();
  const counts = useQuery({
    // Under ["resource", "users"]: any change to an account refreshes the numbers.
    queryKey: ["resource", "users", user.id, "per-organization"],
    queryFn: () =>
      platform.get<Facets>("/resources/users?limit=1&facets=organizationId"),
    enabled,
  });
  // The matrix the session already keeps fresh; it tells how far `users:read` reaches.
  const matrix = useQuery({
    queryKey: permissionMatrixKey(user.id),
    queryFn: getEffectiveMatrix,
    enabled,
    staleTime: 30_000,
  });
  const everyOrganization = !!matrix.data?.modules.some((module) =>
    module.permissions.some(
      (permission) =>
        permission.key === "users:read" &&
        permission.grants[user.role] === "all",
    ),
  );
  const found = counts.data?.facets?.organizationId;
  /** The number of accounts of an organization, or undefined when the caller cannot know it. */
  return (organizationId: string): number | undefined => {
    if (!found) return undefined;
    if (!everyOrganization && organizationId !== user.organizationId)
      return undefined;
    return found.find((entry) => entry.value === organizationId)?.count ?? 0;
  };
}

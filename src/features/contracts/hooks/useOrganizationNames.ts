import { useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { usePermission } from "@/shared/auth/Can";
import { listOrganizations } from "../api";

/**
 * The companies the caller may read (`organizations:read`, the buyer's drafting roles), and the
 * name of one by id as "S015 · Phú Minh Technology JSC": its short code, never the long id a
 * self-registered company gets. Without the permission (a supplier's account) the list is empty
 * and a company shows as its id.
 */
export function useOrganizations() {
  const canRead = usePermission("organizations:read");
  const organizations = useQuery({
    queryKey: ["organizations", "names"],
    queryFn: listOrganizations,
    enabled: canRead,
    staleTime: 5 * 60_000,
  });
  const items = organizations.data?.items;
  const nameOf = useCallback(
    (id: string | null | undefined) => {
      // No supplier company yet (one with no account): nothing to name.
      if (!id) return "";
      const org = items?.find((row) => row.id === id);
      if (!org?.name) return id;
      const code = org.code ?? id;
      return code === org.name ? org.name : `${code} · ${org.name}`;
    },
    [items],
  );
  return { items: items ?? [], nameOf };
}

/** The name of a company by id (`useOrganizations().nameOf`). */
export const useOrganizationNames = () => useOrganizations().nameOf;

import { useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { usePermission } from "@/shared/auth/Can";
import { listOrganizations } from "../api";

/**
 * The name of a company by id, as "S015 · Phú Minh Technology JSC" when the caller may read
 * organizations, else the id alone (a supplier's account reads none).
 */
export function useOrganizationNames() {
  const canRead = usePermission("organizations:read");
  const organizations = useQuery({
    queryKey: ["organizations", "names"],
    queryFn: listOrganizations,
    enabled: canRead,
    staleTime: 5 * 60_000,
  });
  const items = organizations.data?.items;
  return useCallback(
    (id: string) => {
      const name = items?.find((org) => org.id === id)?.name;
      return name ? `${id} · ${name}` : id;
    },
    [items],
  );
}

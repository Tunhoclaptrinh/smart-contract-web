import { platform } from "@/shared/api/platform";

/**
 * Identity's organizations resource (`packages/contracts/resources.json`): only the fields it
 * stores; a field identity leaves empty is not shown.
 */
export interface OrganizationProfile {
  id: string;
  name?: string;
  code?: string;
  kind?: "BUYER" | "SUPPLIER" | "INTERNAL";
  email?: string;
  taxCode?: string;
  address?: string;
  updatedAt?: string;
}

export const getOrganizationProfile = (id: string, signal?: AbortSignal) =>
  platform.get<OrganizationProfile>(
    `/resources/organizations/${encodeURIComponent(id)}`,
    signal,
  );

import { platform } from "@/shared/api/platform";

/** Identity's organizations resource; unsupported business fields are deliberately absent. */
export interface OrganizationProfile {
  id: string;
  name?: string;
  kind?: "BUYER" | "SUPPLIER" | "INTERNAL";
  updatedAt?: string;
}

export const getOrganizationProfile = (id: string, signal?: AbortSignal) =>
  platform.get<OrganizationProfile>(
    `/resources/organizations/${encodeURIComponent(id)}`,
    signal,
  );

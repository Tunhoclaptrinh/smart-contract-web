/** The platform's own organization: its rows are shared with every company (contract service). */
export const PLATFORM_ORG = "OPS";

/** Whose a catalogue row is: absent or the platform's is shared. */
export const ownerOf = (row: { organizationId?: string | null }) =>
  row.organizationId ?? PLATFORM_ORG;

/**
 * Whether the caller may change a row (the service answers 404 otherwise): the platform's staff
 * the shared rows, a company's administrator its company's. Shared rows stay read-only to a
 * company, which copies them instead (Oracle's global and local templates).
 */
export const owns = (
  row: { organizationId?: string | null },
  organizationId: string,
) => ownerOf(row) === organizationId;

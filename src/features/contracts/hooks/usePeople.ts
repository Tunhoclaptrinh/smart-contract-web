import { useQuery } from "@tanstack/react-query";
import { listPeople, type DirectoryPerson } from "../api";
import type { Party } from "../types";

/** A company's people change rarely while a draft is open. */
const STALE_MS = 5 * 60 * 1000;

const usePeopleOf = (organizationId: string | undefined, enabled: boolean) =>
  useQuery({
    queryKey: ["directory-people", organizationId ?? "own"],
    queryFn: () => listPeople(organizationId),
    enabled,
    staleTime: STALE_MS,
    retry: false,
  });

/**
 * The people of both parties of a draft, as CodeCash's upload form listed buyer and supplier
 * signers (`getUploadFormOptions`): the caller's own company and the contract's supplier.
 * `listFor(party)` is null while a list cannot be read, so the step falls back to typing the id.
 */
export function usePeople(supplierId?: string | null) {
  const buyer = usePeopleOf(undefined, true);
  // No supplier company yet (one with no account): no supplier people to offer.
  const supplier = usePeopleOf(supplierId ?? undefined, !!supplierId);
  const listFor = (party: Party): DirectoryPerson[] | null => {
    const query = party === "BUYER" ? buyer : supplier;
    return query.isSuccess ? query.data.items : null;
  };
  const everyone = [
    ...(buyer.data?.items ?? []),
    ...(supplier.data?.items ?? []),
  ];
  const find = (userId: string) =>
    everyone.find((person) => person.userId === userId);
  return { listFor, find };
}

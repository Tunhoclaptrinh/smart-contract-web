import "../registerLocales";
import { useTranslation } from "react-i18next";
import { useCurrentUser } from "@/shared/auth/session";
import { ToneTag } from "@/shared/ui/ToneTag";
import { PLATFORM_ORG, ownerOf, owns } from "../lib/ownership";

type Owned = { organizationId?: string | null };

/**
 * Who owns each catalogue row, for the caller: whether they work for the platform, may change a
 * row, and the tag that says whose it is ("Shared" or "Your company").
 */
export function useOwnership() {
  const { t } = useTranslation("contracts");
  const { organizationId } = useCurrentUser();
  const platform = organizationId === PLATFORM_ORG;
  return {
    platform,
    mine: (row: Owned) => owns(row, organizationId),
    /** A company sees which rows are its own; the platform sees only the shared ones, untagged. */
    tag: (row: Owned) =>
      platform ? null : (
        <span style={{ marginLeft: 8 }} data-testid="owner-tag">
          <ToneTag tone={ownerOf(row) === PLATFORM_ORG ? "neutral" : "indigo"}>
            {t(
              ownerOf(row) === PLATFORM_ORG
                ? "ownership.shared"
                : "ownership.own",
            )}
          </ToneTag>
        </span>
      ),
  };
}

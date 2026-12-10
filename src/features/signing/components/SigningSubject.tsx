import { Space } from "antd";
import { useTranslation } from "react-i18next";
import { TechnicalDetails, TrackingCode } from "@/shared/ui/TechnicalInfo";
import type { SigningScreenOverview } from "../types";

/**
 * What the signer's signature will be bound to, shown right before signing: the document digest
 * (SHA-256) and the contract's pinned rule set from the active signing session/contract snapshot.
 */
export function SigningSubject({
  overview,
}: {
  overview: SigningScreenOverview;
}) {
  const { t } = useTranslation("signing");
  const { t: td } = useTranslation("domain");
  if (!overview.documentSha256 && !overview.ruleSetId) return null;
  const ruleSet = overview.ruleSetId
    ? td(`ruleSet.${overview.ruleSetId}`, {
        defaultValue: overview.ruleSetId,
      })
    : "";

  return (
    <TechnicalDetails
      items={[
        {
          key: "document",
          label: t("subject.basis.DOCUMENT_BYTES"),
          value: overview.documentSha256 ? (
            <TrackingCode code={overview.documentSha256} />
          ) : null,
        },
        {
          key: "rules",
          label: t("subject.rules"),
          value: !overview.ruleSetId ? null : overview.ruleSetVersion ? (
            <Space orientation="vertical" size={0}>
              <span>{t("subject.ruleVersion", { ruleSet })}</span>
              <TrackingCode code={overview.ruleSetVersion} />
            </Space>
          ) : (
            t("subject.ruleSet", { ruleSet })
          ),
        },
      ]}
    />
  );
}

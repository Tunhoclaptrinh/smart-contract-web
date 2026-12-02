import { Alert, Descriptions, Space } from "antd";
import { useTranslation } from "react-i18next";
import { TrackingCode } from "@/shared/ui/TechnicalInfo";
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
    <Alert
      type="info"
      showIcon
      data-testid="signing-subject"
      title={t("subject.title")}
      description={
        <Descriptions
          size="small"
          column={1}
          items={[
            ...(overview.documentSha256
              ? [
                  {
                    key: "document",
                    label: t("subject.basis.DOCUMENT_BYTES"),
                    children: <TrackingCode code={overview.documentSha256} />,
                  },
                ]
              : []),
            ...(overview.ruleSetId
              ? [
                  {
                    key: "rules",
                    label: t("subject.rules"),
                    children: overview.ruleSetVersion ? (
                      <Space orientation="vertical" size={0}>
                        <span>{t("subject.ruleVersion", { ruleSet })}</span>
                        <TrackingCode code={overview.ruleSetVersion} />
                      </Space>
                    ) : (
                      t("subject.ruleSet", { ruleSet })
                    ),
                  },
                ]
              : []),
          ]}
        />
      }
    />
  );
}

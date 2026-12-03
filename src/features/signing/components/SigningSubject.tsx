import { Alert, Descriptions, Space } from "antd";
import { useTranslation } from "react-i18next";
import { TrackingCode } from "@/shared/ui/TechnicalInfo";
import type { SigningSession } from "../transport";

/** Ported from CodeCash: consent binds to the frozen document and rule set. */
export function SigningSubject({ session }: { session: SigningSession }) {
  const { t } = useTranslation("signing");
  const rules = session.contractSnapshot?.ruleSet;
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
            {
              key: "document",
              label: t("subject.basis.DOCUMENT_BYTES"),
              children: <TrackingCode code={session.documentSha256} />,
            },
            {
              key: "rules",
              label: t("subject.rules"),
              children: rules?.id ? (
                <Space orientation="vertical" size={0}>
                  <TrackingCode code={rules.id} />
                  <span>
                    {t("parity.ruleVersion", {
                      version: rules.version ?? t("btl.noData"),
                    })}
                  </span>
                  {rules.hash ? <TrackingCode code={rules.hash} /> : null}
                </Space>
              ) : (
                t("btl.noData")
              ),
            },
          ]}
        />
      }
    />
  );
}

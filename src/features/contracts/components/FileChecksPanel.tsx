import "../registerLocales";
import { useTranslation } from "react-i18next";
import { Alert, Space } from "antd";
import { Section } from "@/shared/ui/Section";
import type { ContractFile } from "@scw/contracts";

/**
 * Lists only what is still missing before the signing positions can be placed.
 *
 * BTL: the contract file is optional (without one, signing builds the PDF from the agreed terms),
 * so only the signers are asked for; they are chosen in step 3.
 */
export function FileChecksPanel({
  file,
  signingSteps,
}: {
  file: ContractFile;
  signingSteps: number;
}) {
  const { t } = useTranslation("contracts", { keyPrefix: "lite" });
  // Nothing chosen yet: the form's own required markers already say what to do.
  if (!file.name && signingSteps === 0) return null;
  const missing = [...(signingSteps > 0 ? [] : [t("checks.noSigners")])];
  if (!missing.length) return null;
  return (
    <Section framed title={t("checks.title")}>
      <Space orientation="vertical" size={8} style={{ width: "100%" }}>
        {missing.map((text) => (
          <Alert key={text} type="warning" showIcon title={text} />
        ))}
      </Space>
    </Section>
  );
}

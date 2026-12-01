import { Alert, Card, Descriptions, Typography } from "antd";
import { useTranslation } from "react-i18next";
import { formatDateTime } from "@/shared/lib/format";
import type { Execution } from "../api";
import styles from "./SmartContractPanel.module.css";

export function SmartContractPanel({ contract }: { contract: Execution }) {
  const { t } = useTranslation("execution");
  const binding = contract.binding;
  return (
    <div className={styles.layout} data-testid="smart-contract">
      <Card size="small" title={t("signedPackage")}>
        {binding ? (
          <Descriptions
            column={1}
            items={[
              {
                key: "rules",
                label: t("ruleSet"),
                children: `${binding.ruleSetId} · ${binding.ruleSetVersion}`,
              },
              {
                key: "sealed",
                label: t("sealedAt"),
                children: formatDateTime(binding.sealedAt),
              },
              {
                key: "hash",
                label: t("sha256"),
                children: (
                  <Typography.Text code style={{ overflowWrap: "anywhere" }}>
                    {binding.documentSha256}
                  </Typography.Text>
                ),
              },
            ]}
          />
        ) : (
          <Alert type="info" showIcon title={t("noSignedPackage")} />
        )}
      </Card>
    </div>
  );
}

import { Steps, Typography } from "antd";
import { useTranslation } from "react-i18next";
import { formatDate } from "@/shared/lib/format";
import type { Execution } from "../api";

export function ContractLifecycleSteps({ contract }: { contract: Execution }) {
  const { t } = useTranslation("execution");
  return (
    <div data-testid="contract-lifecycle">
      <Typography.Title level={5} style={{ marginTop: 0 }}>
        {t("lifecycle.title")}
      </Typography.Title>
      <Steps
        size="small"
        titlePlacement="vertical"
        current={contract.lifecycle === "CLOSED" ? 3 : 2}
        items={[
          { title: t("lifecycle.draft") },
          {
            title: t("lifecycle.signed"),
            content: contract.binding?.sealedAt
              ? formatDate(contract.binding.sealedAt)
              : undefined,
          },
          { title: t("lifecycle.active") },
          { title: t("lifecycle.closed") },
        ]}
      />
    </div>
  );
}

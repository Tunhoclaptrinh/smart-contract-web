import { Tag } from "antd";
import { useTranslation } from "react-i18next";
import type { PendingItem } from "../api";

export function PendingCard({ item }: { item: PendingItem }) {
  const { t } = useTranslation("execution");
  return (
    <Tag
      color={
        item.state === "BLOCKING"
          ? "warning"
          : item.state === "DONE"
            ? "success"
            : "default"
      }
    >
      {t(`condition.${item.subject ?? item.kind}`, {
        defaultValue: t("condition.unknown"),
      })}
      {" · "}
      {t(`conditionState.${item.state}`)}
    </Tag>
  );
}

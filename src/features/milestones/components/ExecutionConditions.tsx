import { Space, Typography } from "antd";
import { useTranslation } from "react-i18next";
import { SideSection } from "@/shared/ui/SidePanel";
import type { PendingItem } from "../api";
import { PendingCard } from "./PendingItems";

export function ExecutionConditions({ items }: { items: PendingItem[] }) {
  const { t } = useTranslation("execution");
  return (
    <SideSection title={t("conditions")}>
      {items.length ? (
        <Space wrap>
          {items.map((item) => (
            <PendingCard key={item.key} item={item} />
          ))}
        </Space>
      ) : (
        <Typography.Text type="secondary">
          {t("nothingBlocking")}
        </Typography.Text>
      )}
    </SideSection>
  );
}

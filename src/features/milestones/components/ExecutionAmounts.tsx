import { useTranslation } from "react-i18next";
import { Money } from "@/shared/ui/Money";
import { InfoGrid, SideSection } from "@/shared/ui/SidePanel";
import type { Milestone } from "../api";

export function ExecutionAmounts({ milestone }: { milestone: Milestone }) {
  const { t } = useTranslation("execution");
  return (
    <SideSection title={t("amounts")}>
      <InfoGrid
        items={[
          {
            key: "planned",
            label: t("planned"),
            value: <Money value={milestone.plannedVnd} context="full" />,
          },
        ]}
      />
    </SideSection>
  );
}

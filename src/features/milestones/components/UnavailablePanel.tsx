import "../i18n";
import { Alert } from "antd";
import { useTranslation } from "react-i18next";
import { SideSection } from "@/shared/ui/SidePanel";
export function UnavailablePanel({
  titleKey,
  featureKey = "service",
  children,
}: {
  titleKey?: string;
  featureKey?: string;
  children?: React.ReactNode;
}) {
  const { t } = useTranslation("milestones");
  const content = (
    <>
      <Alert
        type="info"
        showIcon
        title={t("restore.unavailable")}
        description={t(`restore.missing.${featureKey}`)}
      />
      {children}
    </>
  );
  return titleKey ? (
    <SideSection title={t(titleKey)}>{content}</SideSection>
  ) : (
    content
  );
}

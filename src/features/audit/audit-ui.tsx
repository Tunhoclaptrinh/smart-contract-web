import type { ComponentType, ReactNode } from "react";
import { Alert, Button, Space, Spin } from "antd";
import { useTranslation } from "react-i18next";
import { useSession } from "@/shared/auth/session";
import type { Role } from "@/shared/api/types";
import { AppPage } from "@/shared/layout/AppPage";

export function forAuditRoles(roles: Role[], Screen: ComponentType) {
  return function ProtectedAuditScreen() {
    const { user } = useSession();
    const { t } = useTranslation("audit");
    return user && roles.includes(user.role) ? (
      <Screen />
    ) : (
      <Alert type="error" title={t("tv6.denied")} />
    );
  };
}

export function Screen({
  title,
  children,
  refresh,
}: {
  title: string;
  children: ReactNode;
  refresh?: () => void;
}) {
  const { t } = useTranslation("audit");
  return (
    <AppPage
      active="audit"
      breadcrumb={[{ label: title }]}
      extra={refresh && <Button onClick={refresh}>{t("tv6.refresh")}</Button>}
    >
      <Space orientation="vertical" size="middle" style={{ width: "100%" }}>
        {children}
      </Space>
    </AppPage>
  );
}

export function Result({
  pending,
  failed,
  children,
}: {
  pending: boolean;
  failed: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation("audit");
  if (failed) return <Alert type="error" title={t("tv6.error")} />;
  if (pending) return <Spin aria-label={t("tv6.loading")} />;
  return children;
}

import { useId, type ComponentType, type ReactNode } from "react";
import { Alert, Button, Drawer, Typography } from "antd";
import { ReloadOutlined } from "@ant-design/icons";
import { DataTable, type DataTableProps } from "@scw/ui";
import { useTranslation } from "react-i18next";
import { useSession } from "@/shared/auth/session";
import type { Role } from "@/shared/api/types";
import { AppPage } from "@/shared/layout/AppPage";
import { PageState } from "@/shared/ui/PageState";
import { InfoGrid, type InfoItem } from "@/shared/ui/SidePanel";
import styles from "./Audit.module.css";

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
  refreshing,
}: {
  title: string;
  children: ReactNode;
  refresh?: () => void;
  refreshing?: boolean;
}) {
  const { t } = useTranslation("audit");
  return (
    <AppPage
      active="audit"
      breadcrumb={[{ label: title }]}
      extra={
        refresh && (
          <Button
            icon={<ReloadOutlined aria-hidden />}
            loading={refreshing}
            onClick={refresh}
          >
            {t("tv6.refresh")}
          </Button>
        )
      }
    >
      <div className={styles.content}>{children}</div>
    </AppPage>
  );
}

export function Result({
  pending,
  failed,
  retry,
  children,
}: {
  pending: boolean;
  failed: boolean;
  retry?: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation("audit");
  if (failed)
    return (
      <Alert
        type="error"
        showIcon
        title={t("tv6.error")}
        action={
          retry && (
            <Button size="small" onClick={retry}>
              {t("tv6.retry")}
            </Button>
          )
        }
      />
    );
  if (pending) return <PageState kind="loading" />;
  return children;
}

export function AuditTable<T extends object>(props: DataTableProps<T>) {
  const { t } = useTranslation("audit");
  return (
    <DataTable<T>
      hideCard
      searchable={false}
      mobileCards
      size="middle"
      emptyText={t("tv6.empty")}
      {...props}
    />
  );
}

export function DetailDrawer({
  title,
  items,
  onClose,
}: {
  title: string;
  items: InfoItem[] | null;
  onClose: () => void;
}) {
  const titleId = useId();
  return (
    <Drawer
      open={items !== null}
      onClose={onClose}
      title={<span id={titleId}>{title}</span>}
      aria-labelledby={titleId}
      size="default"
      destroyOnHidden
    >
      {items && <InfoGrid items={items} />}
    </Drawer>
  );
}

export function CodeValue({
  value,
  compact,
  copyLabel,
  copiedLabel,
}: {
  value: string | null | undefined;
  compact?: boolean;
  copyLabel?: string;
  copiedLabel?: string;
}) {
  return value ? (
    <Typography.Text
      className={compact ? styles.codeCompact : styles.code}
      code
      copyable={{
        text: value,
        tooltips:
          copyLabel && copiedLabel ? [copyLabel, copiedLabel] : undefined,
      }}
      ellipsis={compact ? { tooltip: value } : undefined}
    >
      {value}
    </Typography.Text>
  ) : (
    "—"
  );
}

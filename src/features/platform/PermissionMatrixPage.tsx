import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Grid,
  Input,
  Modal,
  Select,
  Space,
  Spin,
  Table,
  Tag,
  Typography,
} from "antd";
import type { ColumnsType } from "antd/es/table";
import type { Role, PermissionScope } from "@scw/contracts";
import { ApiError } from "@scw/api-client";
import { useTranslation } from "react-i18next";
import { AppPage } from "@/shared/layout/AppPage";
import { formatDateTime } from "@/shared/lib/format";
import { useCurrentUser } from "@/shared/auth/session";
import { Can, withPermission } from "@/shared/auth/Can";
import { Forbidden } from "@/shared/auth/Forbidden";
import {
  getAdminMatrix,
  getPermissionHistory,
  permissionMatrixKey,
  resetPermissions,
  updatePermission,
  type EditableScope,
} from "@/shared/api/permissions.api";
import { useActorNames } from "./lib/useActorNames";
import styles from "./PermissionMatrixPage.module.css";

interface Row {
  key: string;
  module: string;
  grants: Partial<Record<Role, PermissionScope>>;
}
interface Edit {
  role: Role;
  permissionKey: string;
  scope: EditableScope;
  before: EditableScope;
}
const scopes: EditableScope[] = ["none", "own", "assigned", "org", "all"];
const color = {
  none: "default",
  own: "cyan",
  assigned: "gold",
  org: "blue",
  all: "purple",
};

function PermissionMatrixPage() {
  const { t } = useTranslation("permissionAdmin");
  const { t: tp } = useTranslation("platform");
  const { t: tc } = useTranslation("common");
  const user = useCurrentUser();
  // On a phone the pinned permission column must leave room for at least one whole role column.
  const narrow = Grid.useBreakpoint().md === false;
  const nameWidth = narrow ? 132 : 240;
  const roleWidth = narrow ? 156 : 180;
  const client = useQueryClient();
  const matrixKey = ["permission-admin", user.id];
  const historyKey = ["permission-admin-history", user.id];
  const matrix = useQuery({ queryKey: matrixKey, queryFn: getAdminMatrix });
  const history = useQuery({
    queryKey: historyKey,
    queryFn: getPermissionHistory,
  });
  const actorName = useActorNames(
    history.data?.map((revision) => revision.actorId) ?? [],
  );
  const [module, setModule] = useState<string>("all");
  const [edit, setEdit] = useState<Edit | null>(null);
  const [reason, setReason] = useState("");
  const [resetStep, setResetStep] = useState<0 | 1 | 2>(0);
  const [expectedVersion, setExpectedVersion] = useState(0);
  const save = useMutation({
    mutationFn: () =>
      edit
        ? updatePermission({ ...edit, reason, version: expectedVersion })
        : resetPermissions(reason, expectedVersion),
    onSuccess: async (next) => {
      client.setQueryData(matrixKey, next);
      client.setQueryData(permissionMatrixKey(user.id), next);
      setEdit(null);
      setResetStep(0);
      setReason("");
      await Promise.all([
        client.invalidateQueries({ queryKey: ["permission-matrix"] }),
        client.invalidateQueries({ queryKey: ["permission-admin-history"] }),
      ]);
    },
    onError: (error) => {
      if (error instanceof ApiError && error.code === "VERSION_CONFLICT")
        void client.invalidateQueries({ queryKey: matrixKey });
    },
  });
  const errorText = (error: unknown) =>
    t(`errors.${error instanceof ApiError ? error.code : "REQUEST_FAILED"}`, {
      defaultValue: t("errors.REQUEST_FAILED"),
    });
  const permissionName = (key: string) =>
    tp(`permissions.items.${key}`, { defaultValue: key, nsSeparator: false });
  const roleName = (role: Role) => tc(`roles.${role}.name`);
  const startEdit = (row: Row, role: Role, scope: EditableScope) => {
    if (scope === (row.grants[role] ?? "none")) return;
    save.reset();
    setReason("");
    setExpectedVersion(matrix.data?.version ?? 0);
    setEdit({
      role,
      permissionKey: row.key,
      scope,
      before: row.grants[role] ?? "none",
    });
  };
  const cancel = () => {
    if (save.isPending) return;
    setEdit(null);
    setResetStep(0);
    save.reset();
  };
  const rows: Row[] =
    matrix.data?.modules.flatMap((m) =>
      m.permissions.map((p) => ({ ...p, module: m.key })),
    ) ?? [];
  const columns: ColumnsType<Row> = [
    {
      title: t("permission"),
      dataIndex: "key",
      fixed: "left",
      width: nameWidth,
      render: (key: string) => permissionName(key),
    },
    ...(matrix.data?.roles ?? []).map((role) => ({
      title: roleName(role),
      key: role,
      width: roleWidth,
      render: (_: unknown, row: Row) => {
        const current = row.grants[role] ?? "none";
        return (
          <div className={styles[current]}>
            <Can permission="administration:update">
              {(allowed) =>
                allowed ? (
                  <Select<EditableScope>
                    className={styles.scopeSelect}
                    // The list is as wide as its longest scope, not as the narrow cell.
                    popupMatchSelectWidth={false}
                    aria-label={t("editLabel", {
                      role: roleName(role),
                      permission: row.key,
                    })}
                    value={current}
                    onChange={(scope) => startEdit(row, role, scope)}
                    disabled={save.isPending}
                    options={scopes
                      .filter(
                        (scope) =>
                          scope !== "all" ||
                          matrix.data?.maxScope[role] === "all",
                      )
                      .map((scope) => ({
                        value: scope,
                        label: t(`scope.${scope}`),
                      }))}
                  />
                ) : (
                  <Tag color={color[current]}>{t(`scope.${current}`)}</Tag>
                )
              }
            </Can>
          </div>
        );
      },
    })),
  ];
  const denied =
    matrix.error instanceof ApiError && matrix.error.status === 403;
  return (
    <AppPage
      active="platform"
      breadcrumb={[{ label: t("title") }]}
      extra={
        <Can permission="administration:update">
          {(allowed) =>
            allowed && (
              <Button
                danger
                onClick={() => {
                  save.reset();
                  setReason("");
                  setExpectedVersion(matrix.data?.version ?? 0);
                  setResetStep(1);
                }}
                disabled={!matrix.data || save.isPending}
              >
                {t("reset")}
              </Button>
            )
          }
        </Can>
      }
    >
      {denied ? (
        <Forbidden />
      ) : matrix.isError ? (
        <Alert type="error" showIcon title={errorText(matrix.error)} />
      ) : matrix.isPending ? (
        <Spin aria-label={t("loading")} />
      ) : (
        <>
          <Space className={styles.toolbar} wrap>
            <label htmlFor="permission-module">{t("module")}</label>
            <Select
              id="permission-module"
              aria-label={t("module")}
              value={module}
              onChange={setModule}
              className={styles.moduleSelect}
              options={[
                { value: "all", label: t("allModules") },
                ...matrix.data.modules.map((m) => ({
                  value: m.key,
                  label: tp(`permissions.modules.${m.key}`, {
                    defaultValue: m.key,
                  }),
                })),
              ]}
            />
            <Tag>{t("version", { version: matrix.data.version })}</Tag>
          </Space>
          <Table<Row>
            columns={columns}
            dataSource={
              module === "all"
                ? rows
                : rows.filter((row) => row.module === module)
            }
            rowKey="key"
            pagination={{ pageSize: 15 }}
            scroll={{ x: nameWidth + matrix.data.roles.length * roleWidth }}
          />
          <Typography.Title level={2}>{t("history")}</Typography.Title>
          {history.isError ? (
            history.error instanceof ApiError &&
            history.error.status === 403 ? (
              <Forbidden />
            ) : (
              <Alert type="error" title={errorText(history.error)} />
            )
          ) : (
            <Table
              dataSource={history.data ?? []}
              rowKey="id"
              loading={history.isPending}
              scroll={{ x: 850 }}
              pagination={{ pageSize: 10 }}
              columns={[
                { title: t("revision"), dataIndex: "version", width: 90 },
                {
                  title: t("time"),
                  dataIndex: "createdAt",
                  width: 190,
                  render: (value: string) => formatDateTime(value),
                },
                {
                  title: t("actor"),
                  key: "actor",
                  width: 180,
                  render: (_, row) =>
                    `${actorName(row.actorId)} (${roleName(row.actorRole)})`,
                },
                {
                  title: t("changes"),
                  key: "changes",
                  render: (_, row) =>
                    row.changes.map((change, index) => (
                      <div key={index}>
                        {roleName(change.role)} ·{" "}
                        {permissionName(change.permissionKey)}:{" "}
                        {t(`scope.${change.before}`)} →{" "}
                        {t(`scope.${change.after}`)}
                      </div>
                    )),
                },
                { title: t("reason"), dataIndex: "reason" },
              ]}
            />
          )}
        </>
      )}
      <Modal
        open={!!edit || resetStep > 0}
        title={
          edit
            ? t("confirmEdit")
            : resetStep === 1
              ? t("confirmReset")
              : t("confirmResetFinal")
        }
        onCancel={cancel}
        onOk={() => {
          if (resetStep === 1) setResetStep(2);
          else save.mutate();
        }}
        confirmLoading={save.isPending}
        okText={resetStep === 1 ? t("continue") : t("save")}
        cancelText={t("cancel")}
        okButtonProps={{
          disabled: resetStep !== 1 && !reason.trim(),
          danger: !edit,
        }}
        destroyOnHidden
      >
        {edit ? (
          <Typography.Paragraph>
            {roleName(edit.role)} · {permissionName(edit.permissionKey)}:{" "}
            {t(`scope.${edit.before}`)} → {t(`scope.${edit.scope}`)}
          </Typography.Paragraph>
        ) : (
          <Alert type="warning" title={t("resetWarning")} />
        )}
        {resetStep !== 1 && (
          <>
            <label htmlFor="permission-reason">{t("reason")}</label>
            <Input.TextArea
              id="permission-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={1000}
              rows={3}
              disabled={save.isPending}
              aria-required="true"
            />
          </>
        )}
        {save.isError && (
          <Alert
            className={styles.error}
            type="error"
            showIcon
            title={errorText(save.error)}
          />
        )}
      </Modal>
    </AppPage>
  );
}

export default withPermission(PermissionMatrixPage, "administration:update");

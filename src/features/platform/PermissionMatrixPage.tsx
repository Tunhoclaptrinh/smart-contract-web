import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Empty,
  Grid,
  Input,
  Modal,
  Select,
  Table,
  Tag,
  Tooltip,
  Typography,
} from "antd";
import {
  CheckCircleFilled,
  EyeOutlined,
  MinusOutlined,
} from "@ant-design/icons";
import {
  DataTable,
  DetailModal,
  PageContainer,
  type FilterConfig,
  type StatisticsItem,
} from "@scw/ui";
import type { Entity, ListSpec, PermissionScope, Role } from "@scw/contracts";
import { ApiError } from "@scw/api-client";
import { useTranslation } from "react-i18next";
import { AppPage } from "@/shared/layout/AppPage";
import { formatDateTime } from "@/shared/lib/format";
import { localList, useListQuery } from "@/shared/lib/useListQuery";
import { statSpan } from "@/shared/lib/statLayout";
import { platform } from "@/shared/api/platform";
import { useCurrentUser } from "@/shared/auth/session";
import { Can, usePermission, withPermission } from "@/shared/auth/Can";
import { Forbidden } from "@/shared/auth/Forbidden";
import { ClickableCell } from "@/shared/ui/ClickableCell";
import { TableRowActions } from "@/shared/ui/TableRowActions";
import { columnSearch } from "@/shared/ui/columnSearch";
import { STAT_TONE } from "@/shared/ui/statTone";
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
  grants: Partial<Record<Role, EditableScope>>;
}
interface Edit {
  role: Role;
  permissionKey: string;
  scope: EditableScope;
  before: EditableScope;
}
const scopes: EditableScope[] = ["none", "own", "assigned", "org", "all"];
const scopeColor: Record<PermissionScope, string> = {
  all: "purple",
  org: "blue",
  own: "cyan",
  assigned: "gold",
};
const roleColor: Record<Role, { bg: string; value: string }> = {
  CONTRACT_OWNER: { ...STAT_TONE.blue },
  LEGAL_REVIEWER: { ...STAT_TONE.indigo },
  FINANCE_APPROVER: { ...STAT_TONE.green },
  SECONDARY_APPROVER: { ...STAT_TONE.sky },
  ADMIN_AUDITOR: { ...STAT_TONE.red },
  SYSTEM_ADMIN: { ...STAT_TONE.orange },
  AUDITOR: { ...STAT_TONE.violet },
  SUPPLIER: { ...STAT_TONE.amber },
  ORG_ADMIN: { ...STAT_TONE.sky },
};
/** A grant the matrix stores; "none" (or a missing entry) is no grant. */
const granted = (scope: EditableScope | undefined): scope is PermissionScope =>
  !!scope && scope !== "none";

/**
 * The permission matrix the API enforces, laid out as CodeCash's read-only matrix (statistics per
 * role, module tabs, search, filters, holders, detail). Unlike CodeCash, the administrator changes
 * a role's scope in place; every change asks for a reason and is kept in the history below.
 */
function PermissionMatrixPage() {
  const { t } = useTranslation("permissionAdmin");
  const { t: tp } = useTranslation("platform");
  const { t: tc } = useTranslation("common");
  const user = useCurrentUser();
  const canEdit = usePermission("administration:update");
  // On a phone the pinned permission column must leave room for at least one whole role column.
  const narrow = Grid.useBreakpoint().md === false;
  const nameWidth = narrow ? 132 : 240;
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
  // Every account, page by page (the API serves at most 100 per page), to count holders exactly.
  const canListUsers = usePermission("users:read");
  const users = useQuery({
    queryKey: ["resource", "users", user.id, "permission-holders"],
    queryFn: async () => {
      const all: Entity[] = [];
      for (let page = 1; ; page++) {
        const part = await platform
          .resource<Entity>("users")
          .list({ page, limit: 100 });
        all.push(...part.items);
        if (all.length >= part.total || !part.items.length) return all;
      }
    },
    retry: false,
    // Only account administrators list users; the holder counts then show "—".
    enabled: canListUsers,
  });
  const [detail, setDetail] = useState<Row>();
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
  // Permission keys contain ":", which i18next would read as a namespace separator.
  const name = (key: string) =>
    tp(`permissions.items.${key}`, { defaultValue: key, nsSeparator: false });
  const moduleName = (key: string) =>
    tp(`permissions.modules.${key}`, { defaultValue: key });
  const roleName = (role: Role) => tc(`roles.${role}.name`);

  const roles = useMemo(() => matrix.data?.roles ?? [], [matrix.data]);
  const rows = useMemo<Row[]>(
    () =>
      (matrix.data?.modules ?? []).flatMap((module) =>
        module.permissions.map((permission) => ({
          key: permission.key,
          module: module.key,
          grants: permission.grants,
        })),
      ),
    [matrix.data],
  );
  // The open detail follows the matrix after a save.
  const shown = detail && rows.find((row) => row.key === detail.key);
  const holders = (row: Row) =>
    (users.data ?? []).filter(
      (account) =>
        granted(row.grants[account.role as Role]) && account.active !== false,
    );
  // The matrix is one document; the list engine searches, filters and pages it in the browser.
  const spec = useMemo<ListSpec<Row>>(
    () => ({
      fields: {
        key: {
          value: (r) =>
            `${r.key} ${tp(`permissions.items.${r.key}`, { defaultValue: r.key, nsSeparator: false })}`,
          filter: "contains",
          sort: true,
        },
        module: { value: (r) => r.module, filter: "eq", facet: true },
        role: {
          value: (r) =>
            Object.entries(r.grants)
              .filter(([, scope]) => granted(scope))
              .map(([role]) => role),
          filter: "eq",
          facet: true,
        },
        scope: {
          value: (r) => [...new Set(Object.values(r.grants).filter(granted))],
          filter: "eq",
        },
        ...Object.fromEntries(
          roles.map((role) => [
            role,
            {
              value: (r: Row) => (granted(r.grants[role]) ? "granted" : "none"),
              filter: "eq" as const,
            },
          ]),
        ),
      },
      search: (r) => [
        r.key,
        tp(`permissions.items.${r.key}`, {
          defaultValue: r.key,
          nsSeparator: false,
        }),
        tp(`permissions.modules.${r.module}`, { defaultValue: r.module }),
      ],
      defaultSort: { by: "key", order: "asc" },
    }),
    [roles, tp],
  );
  const list = useListQuery<Row>({
    syncUrl: true,
    auditExport: "permissions",
    key: ["permissions", "table", user.id, matrix.dataUpdatedAt],
    fetch: localList(rows, spec),
    pageSize: 20,
    sort: { by: "key", order: "asc" },
  });
  const { filters, setFilter } = list;
  const tab = filters.module?.length === 1 ? String(filters.module[0]) : "ALL";
  const changeTab = (key: string) =>
    setFilter("module", key === "ALL" ? undefined : [key]);

  const startEdit = (row: Row, role: Role, scope: EditableScope) => {
    const before = row.grants[role] ?? "none";
    if (scope === before) return;
    save.reset();
    setReason("");
    setExpectedVersion(matrix.data?.version ?? 0);
    setEdit({ role, permissionKey: row.key, scope, before });
  };
  const cancel = () => {
    if (save.isPending) return;
    setEdit(null);
    setResetStep(0);
    save.reset();
  };

  const statistics: StatisticsItem[] = [
    {
      title: tp("permissions.columns.permission"),
      value: rows.length,
      backgroundColor: "var(--bg-surface-alt)",
      valueColor: "var(--text-primary)",
      colSpan: statSpan(0, roles.length + 1),
      selected: !filters.role,
      onClick: () => setFilter("role", undefined),
    },
    ...roles.map((role, index) => ({
      title: roleName(role),
      value: rows.filter((row) => granted(row.grants[role])).length,
      backgroundColor: roleColor[role].bg,
      valueColor: roleColor[role].value,
      selected: filters.role?.[0] === role,
      colSpan: statSpan(index + 1, roles.length + 1),
      onClick: () =>
        setFilter("role", filters.role?.[0] === role ? undefined : [role]),
    })),
  ];
  const filterConfig: FilterConfig[] = [
    {
      key: "role",
      label: tp("permissions.grantedTo"),
      type: "select",
      operators: ["eq"],
      options: roles.map((role) => ({ value: role, label: roleName(role) })),
    },
    {
      key: "scope",
      label: tp("permissions.scopeLabel"),
      type: "select",
      operators: ["eq"],
      options: (["all", "org", "own", "assigned"] as const).map((scope) => ({
        value: scope,
        label: tp(`permissions.scope.${scope}`),
      })),
    },
  ];
  const grantCell = (scope: EditableScope | undefined) =>
    granted(scope) ? (
      <Tooltip title={tp(`permissions.scopeHint.${scope}`)}>
        <Tag
          color={scopeColor[scope]}
          icon={<CheckCircleFilled />}
          style={{ margin: 0 }}
        >
          {tp(`permissions.scope.${scope}`)}
        </Tag>
      </Tooltip>
    ) : (
      <Tooltip title={tp("permissions.notGranted")}>
        <MinusOutlined style={{ color: "var(--text-muted)" }} />
      </Tooltip>
    );
  /** The administrator's control: the scope as a coloured, borderless choice. */
  const scopeControl = (row: Row, role: Role) => {
    const current = row.grants[role] ?? "none";
    return (
      <Select<EditableScope>
        className={`${styles.scopeSelect} ${styles[current]}`}
        variant="borderless"
        size="small"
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
            (scope) => scope !== "all" || matrix.data?.maxScope[role] === "all",
          )
          .map((scope) => ({ value: scope, label: t(`scope.${scope}`) }))}
      />
    );
  };

  const columns = [
    {
      ...list.column("key"),
      dataIndex: "key",
      title: tp("permissions.columns.permission"),
      width: nameWidth,
      fixed: "left" as const,
      sorter: true,
      ...columnSearch(),
      render: (key: string, row: Row) => (
        <ClickableCell onOpen={() => setDetail(row)}>
          <Typography.Text strong>{name(key)}</Typography.Text>
          <div>
            <Typography.Text type="secondary" code style={{ fontSize: 12 }}>
              {key}
            </Typography.Text>
          </div>
        </ClickableCell>
      ),
    },
    {
      ...list.column("module"),
      dataIndex: "module",
      title: tp("permissions.columns.module"),
      width: 150,
      filters: (matrix.data?.modules ?? []).map((m) => ({
        text: moduleName(m.key),
        value: m.key,
      })),
      filterMultiple: false,
      // A long module name stays inside its column; the full name is in the tooltip.
      render: (module: string) => (
        <Tooltip title={moduleName(module)}>
          <Tag className={styles.moduleTag}>{moduleName(module)}</Tag>
        </Tooltip>
      ),
    },
    ...roles.map((role) => ({
      ...list.column(role),
      title: roleName(role),
      align: "center" as const,
      width: canEdit ? 160 : 140,
      filters: [
        { text: tp("permissions.grantedTo"), value: "granted" },
        { text: tp("permissions.notGranted"), value: "none" },
      ],
      filterMultiple: false,
      render: (_: unknown, row: Row) =>
        canEdit ? scopeControl(row, role) : grantCell(row.grants[role]),
    })),
    {
      key: "holders",
      title: tp("permissions.columns.holders"),
      align: "right" as const,
      width: 120,
      render: (_: unknown, row: Row) =>
        users.isSuccess ? holders(row).length : "—",
    },
  ];

  const onExport = list.exporter(
    columns,
    {
      key: (row) => ({
        [tp("permissions.columns.permission")]: name(row.key),
        key: row.key,
      }),
      module: (row) => moduleName(row.module),
      ...Object.fromEntries(
        roles.map((role) => [
          role,
          (row: Row) => {
            const scope = row.grants[role];
            return granted(scope) ? tp(`permissions.scope.${scope}`) : "";
          },
        ]),
      ),
      holders: (row) => (users.isSuccess ? holders(row).length : ""),
    },
    "permission-matrix",
  );

  const denied =
    matrix.error instanceof ApiError && matrix.error.status === 403;
  return (
    <AppPage
      active="platform"
      breadcrumb={[
        { label: tp("title"), to: "/platform/organizations" },
        { label: tp("permissions.title") },
      ]}
      tags={
        matrix.data ? (
          <Tag>{t("version", { version: matrix.data.version })}</Tag>
        ) : undefined
      }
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
      ) : (
        <PageContainer>
          {matrix.isError ? (
            <Alert type="error" showIcon title={errorText(matrix.error)} />
          ) : null}
          <DataTable<Row>
            mobileCards
            columnSettings={{ storageKey: "permissions" }}
            hideCard
            rowKey="key"
            columns={columns}
            {...list.table}
            loading={list.table.loading || matrix.isPending}
            scroll={{
              x:
                nameWidth +
                150 +
                roles.length * (canEdit ? 160 : 140) +
                120 +
                96,
            }}
            statisticsData={statistics}
            tabs={[
              { key: "ALL", label: tp("permissions.allModules") },
              ...(matrix.data?.modules ?? []).map((m) => ({
                key: m.key,
                label: moduleName(m.key),
              })),
            ]}
            activeTab={tab}
            onTabChange={changeTab}
            searchPlaceholder={tp("permissions.searchPlaceholder")}
            filters={filterConfig}
            onRefresh={() => {
              void matrix.refetch();
              void history.refetch();
              if (canListUsers) void users.refetch();
            }}
            exportable
            exportFilename="permission-matrix"
            onExport={(options) => void onExport(options)}
            actionsWidth={96}
            customActions={(row) => (
              <TableRowActions
                primary={{
                  label: tp("permissions.detail"),
                  icon: <EyeOutlined />,
                  tone: "neutral",
                  onClick: () => setDetail(row),
                }}
              />
            )}
          />
          <section className={styles.history}>
            <Typography.Title level={5}>{t("history")}</Typography.Title>
            {history.isError ? (
              history.error instanceof ApiError &&
              history.error.status === 403 ? (
                <Forbidden />
              ) : (
                <Alert type="error" title={errorText(history.error)} />
              )
            ) : (
              <Table
                size="middle"
                dataSource={history.data ?? []}
                rowKey="id"
                loading={history.isPending}
                scroll={{ x: 850 }}
                pagination={{ pageSize: 10, hideOnSinglePage: true }}
                columns={[
                  { title: t("revision"), dataIndex: "version", width: 90 },
                  {
                    title: t("time"),
                    dataIndex: "createdAt",
                    width: 170,
                    render: (value: string) => formatDateTime(value),
                  },
                  {
                    title: t("actor"),
                    key: "actor",
                    width: 220,
                    render: (_, row) =>
                      `${actorName(row.actorId)} (${roleName(row.actorRole)})`,
                  },
                  {
                    title: t("changes"),
                    key: "changes",
                    render: (_, row) =>
                      row.changes.map((change, index) => (
                        <div key={index}>
                          {roleName(change.role)} · {name(change.permissionKey)}
                          : {t(`scope.${change.before}`)} →{" "}
                          {t(`scope.${change.after}`)}
                        </div>
                      )),
                  },
                  { title: t("reasonColumn"), dataIndex: "reason" },
                ]}
              />
            )}
          </section>
        </PageContainer>
      )}
      <DetailModal
        open={!!shown}
        title={shown ? name(shown.key) : undefined}
        record={shown}
        width={720}
        onClose={() => setDetail(undefined)}
        items={
          shown
            ? [
                {
                  key: "key",
                  label: tp("permissions.columns.permission"),
                  value: <Typography.Text code>{shown.key}</Typography.Text>,
                },
                {
                  key: "module",
                  label: tp("permissions.columns.module"),
                  value: moduleName(shown.module),
                },
                ...roles.map((role) => ({
                  key: role,
                  label: roleName(role),
                  value: grantCell(shown.grants[role]),
                })),
              ]
            : []
        }
      >
        {shown ? (
          <>
            <Typography.Title level={5}>
              {tp("permissions.usersHolding")}
            </Typography.Title>
            {holders(shown).length ? (
              holders(shown).map((account) => (
                <div key={account.id} className={styles.holder}>
                  <span>
                    <Typography.Text strong>
                      {String(account.displayName)}
                    </Typography.Text>{" "}
                    <Typography.Text type="secondary">
                      {String(account.email)}
                    </Typography.Text>
                  </span>
                  <Tag style={{ margin: 0 }}>
                    {roleName(account.role as Role)}
                  </Tag>
                </div>
              ))
            ) : (
              <Empty description={tp("permissions.noHolders")} />
            )}
          </>
        ) : null}
      </DetailModal>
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
            {roleName(edit.role)} · {name(edit.permissionKey)}:{" "}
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

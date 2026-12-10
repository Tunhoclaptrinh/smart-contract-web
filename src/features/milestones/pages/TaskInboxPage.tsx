import { useState } from "react";
import {
  ArrowRightOutlined,
  EyeOutlined,
  FileSearchOutlined,
} from "@ant-design/icons";
import { Alert, Tag } from "antd";
import { useQuery } from "@tanstack/react-query";
import { fold, MAX_PAGE_SIZE } from "@scw/contracts";
import { DataTable, DetailModal, PageContainer } from "@scw/ui";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import { usePermission, withPermission } from "@/shared/auth/Can";
import { useCurrentUser } from "@/shared/auth/session";
import { AppPage } from "@/shared/layout/AppPage";
import { formatDate } from "@/shared/lib/format";
import { PageState } from "@/shared/ui/PageState";
import { STAT_TONE } from "@/shared/ui/statTone";
import { TableRowActions } from "@/shared/ui/TableRowActions";
import {
  disputePath,
  executionPath,
  listTasks,
  milestoneActionPath,
  milestoneApprovalPath,
  milestoneDecisionPath,
  type ExecutionTask,
} from "../api";
import "../i18n";
import styles from "./TaskInboxPage.module.css";

const groups = ["MINE", "UPCOMING", "WAITING"] as const;
type Group = ExecutionTask["group"] | "ALL";

async function loadTasks(signal: AbortSignal) {
  const first = await listTasks(1, MAX_PAGE_SIZE, signal);
  const tasks = new Map(first.items.map((row) => [row.id, row]));
  for (let page = 2; (page - 1) * first.limit < first.total; page++) {
    const next = await listTasks(page, first.limit, signal);
    if (next.page !== page) break;
    next.items.forEach((row) => tasks.set(row.id, row));
  }
  return [...tasks.values()];
}

function taskPath(task: ExecutionTask, mayReadApprovals: boolean) {
  if (task.kind === "REVIEW_AMENDMENT")
    return `${executionPath(task.contractId)}?tab=amendments`;
  if (task.kind === "REVIEW_LIQUIDATION" || task.kind === "LIQUIDATE_CONTRACT")
    return `${executionPath(task.contractId)}?tab=liquidation`;
  if (task.kind === "DECIDE_EXCEPTION")
    return `${milestoneDecisionPath(task.contractId, task.sequence)}#exceptions`;
  if (task.kind === "RESOLVE_DISPUTE")
    return disputePath(task.contractId, task.sequence);
  if (task.kind === "TRANSFER_PAYMENT")
    return milestoneApprovalPath(task.contractId, task.sequence);
  if (task.kind === "APPROVE_PAYMENT")
    return mayReadApprovals
      ? milestoneApprovalPath(task.contractId, task.sequence)
      : `${milestoneActionPath(task.milestoneId)}#approval`;
  if (task.kind === "FOLLOW_UP" || task.kind === "REVIEW_EXCEPTION")
    return executionPath(task.contractId);
  return milestoneActionPath(task.milestoneId);
}

function TaskInboxPage() {
  const { t } = useTranslation(["execution", "milestones", "domain"]);
  const navigate = useNavigate();
  const mayReadApprovals = usePermission("approvals:read");
  const { id: userId } = useCurrentUser();
  const result = useQuery({
    queryKey: ["execution-tasks", userId],
    queryFn: ({ signal }) => loadTasks(signal),
  });
  const [group, setGroup] = useState<Group>("MINE");
  const [search, setSearch] = useState("");
  const [detail, setDetail] = useState<ExecutionTask>();
  const tasks = result.data ?? [];
  const counts = Object.fromEntries(
    groups.map((key) => [key, tasks.filter((row) => row.group === key).length]),
  );
  const kind = (row: ExecutionTask) =>
    t(`taskKind.${row.kind}`, {
      defaultValue: t(`domain:taskKind.${row.kind}`),
    });
  const condition = (row: ExecutionTask) =>
    (row.conditions ?? [])
      .map((item) =>
        t(`condition.${item.subject ?? item.kind}`, {
          defaultValue: t("condition.unknown"),
        }),
      )
      .join(", ");
  const term = fold(search.trim());
  const shown = tasks.filter(
    (row) =>
      (group === "ALL" || group === row.group) &&
      (!term ||
        [
          row.contractTitle,
          row.contractId,
          row.milestoneId,
          kind(row),
          condition(row),
        ].some((field) => fold(field).includes(term))),
  );
  const colors = {
    MINE: STAT_TONE.blue,
    UPCOMING: STAT_TONE.amber,
    WAITING: STAT_TONE.sky,
  };

  return (
    <AppPage active="executionTasks" breadcrumb={[{ label: t("tasks") }]}>
      <PageContainer>
        {result.isError && (
          <PageState kind="error" onRetry={() => void result.refetch()} />
        )}
        {result.isSuccess && group !== "ALL" && (
          <Alert
            type="info"
            showIcon
            title={t(`milestones:inbox.groupHint.${group}`)}
          />
        )}
        <DataTable<ExecutionTask>
          mobileCards
          hideCard
          rowKey="id"
          loading={result.isPending}
          scroll={{ x: 860 }}
          dataSource={shown}
          emptyText={t("noTasks")}
          statisticsData={groups.map((key) => ({
            title: t(`milestones:inbox.group.${key}`),
            value: counts[key],
            selected: group === key,
            colSpan: { xs: 12, md: 8 },
            backgroundColor: colors[key].bg,
            valueColor: colors[key].value,
            onClick: () => setGroup(group === key ? "ALL" : key),
          }))}
          tabs={[
            ...groups.map((key) => ({
              key,
              label: `${t(`group.${key}`)} (${counts[key]})`,
            })),
            { key: "ALL", label: t("milestones:inbox.tabs.ALL") },
          ]}
          activeTab={group}
          onTabChange={(key) => setGroup(key as Group)}
          onSearch={setSearch}
          searchPlaceholder={t("milestones:inbox.searchPlaceholder")}
          columnSettings={{ storageKey: "execution-tasks" }}
          columns={[
            {
              key: "kind",
              title: t("task"),
              width: 225,
              render: (_, row) => (
                <>
                  <strong>{kind(row)}</strong>
                  {condition(row) && (
                    <div className={styles.secondary}>{condition(row)}</div>
                  )}
                </>
              ),
            },
            {
              key: "group",
              title: t("group.title"),
              width: 150,
              render: (_, row) => <Tag>{t(`group.${row.group}`)}</Tag>,
            },
            {
              key: "contract",
              title: t("contract"),
              width: 230,
              render: (_, row) => (
                <>
                  <Link to={executionPath(row.contractId)}>
                    {row.contractTitle}
                  </Link>
                  <div className={styles.secondary}>
                    <Link to={taskPath(row, mayReadApprovals)}>
                      {t("domain:milestoneNo", { no: row.sequence })}
                    </Link>
                  </div>
                </>
              ),
            },
            {
              key: "dueDate",
              title: t("due"),
              width: 110,
              render: (_, row) => (row.dueDate ? formatDate(row.dueDate) : "—"),
            },
          ]}
          showActions
          actionsWidth={104}
          customActions={(row) => (
            <TableRowActions
              primary={{
                label: kind(row),
                icon: <ArrowRightOutlined />,
                onClick: () => navigate(taskPath(row, mayReadApprovals)),
              }}
              menu={[
                {
                  key: "detail",
                  icon: <EyeOutlined />,
                  label: t("milestones:inbox.actions.detail"),
                  onClick: () => setDetail(row),
                },
                {
                  key: "contract",
                  icon: <FileSearchOutlined />,
                  label: t("milestones:inbox.actions.openContract"),
                  onClick: () => navigate(executionPath(row.contractId)),
                },
              ]}
              moreLabel={t("milestones:inbox.actions.more")}
            />
          )}
        />
      </PageContainer>
      <DetailModal
        open={!!detail}
        title={detail && kind(detail)}
        onClose={() => setDetail(undefined)}
        record={detail}
        items={
          detail
            ? [
                {
                  key: "group",
                  label: t("group.title"),
                  value: t(`group.${detail.group}`),
                },
                {
                  key: "contract",
                  label: t("contract"),
                  value: detail.contractTitle,
                },
                {
                  key: "due",
                  label: t("due"),
                  value: detail.dueDate ? formatDate(detail.dueDate) : "—",
                },
                ...(condition(detail)
                  ? [
                      {
                        key: "required",
                        label: t("conditions"),
                        value: condition(detail),
                      },
                    ]
                  : []),
              ]
            : []
        }
      />
    </AppPage>
  );
}

export default withPermission(TaskInboxPage, "tasks:read");

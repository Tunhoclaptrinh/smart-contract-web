import { useState } from "react";
import { Table, Tag } from "antd";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { withPermission } from "@/shared/auth/Can";
import { AppPage } from "@/shared/layout/AppPage";
import { formatDate } from "@/shared/lib/format";
import { PageState } from "@/shared/ui/PageState";
import {
  disputePath,
  executionPath,
  listTasks,
  milestoneActionPath,
  type ExecutionTask,
} from "../api";
import styles from "./ExecutionsPage.module.css";

function TaskInboxPage() {
  const { t } = useTranslation("execution");
  const [page, setPage] = useState(1);
  const result = useQuery({
    queryKey: ["execution-tasks", page],
    queryFn: ({ signal }) => listTasks(page, 20, signal),
  });
  return (
    <AppPage active="executionTasks" breadcrumb={[{ label: t("tasks") }]}>
      <div className={styles.page}>
        {result.isError ? (
          <PageState kind="error" onRetry={() => void result.refetch()} />
        ) : (
          <Table<ExecutionTask>
            rowKey="id"
            loading={result.isPending}
            dataSource={result.data?.items ?? []}
            locale={{ emptyText: t("noTasks") }}
            pagination={{
              current: result.data?.page ?? page,
              pageSize: result.data?.limit ?? 20,
              total: result.data?.total ?? 0,
              showSizeChanger: false,
              onChange: setPage,
            }}
            columns={[
              {
                key: "type",
                title: t("task"),
                render: (_, row) =>
                  t(`taskKind.${row.kind}`, { defaultValue: row.kind }),
              },
              {
                key: "group",
                title: t("group.title"),
                render: (_, row) => <Tag>{t(`group.${row.group}`)}</Tag>,
              },
              {
                key: "contract",
                title: t("contract"),
                render: (_, row) => (
                  <Link
                    to={
                      row.kind === "RESOLVE_DISPUTE"
                        ? disputePath(row.contractId, row.sequence)
                        : executionPath(row.contractId)
                    }
                  >
                    {row.contractTitle}
                  </Link>
                ),
              },
              {
                key: "sequence",
                title: t("milestone"),
                render: (_, row) => (
                  <Link
                    to={
                      row.kind === "RESOLVE_DISPUTE"
                        ? disputePath(row.contractId, row.sequence)
                        : milestoneActionPath(row.milestoneId)
                    }
                  >
                    {row.sequence}
                  </Link>
                ),
              },
              {
                key: "due",
                title: t("due"),
                render: (_, row) =>
                  row.dueDate ? formatDate(row.dueDate) : "—",
              },
            ]}
          />
        )}
      </div>
    </AppPage>
  );
}

export default withPermission(TaskInboxPage, "tasks:read");

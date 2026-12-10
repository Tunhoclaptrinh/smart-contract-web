import { useState } from "react";
import { Alert, Button, Popconfirm, Tag } from "antd";
import { RedoOutlined } from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { formatDateTime } from "@/shared/lib/format";
import { auditApi, type DeadLetter } from "./api";
import styles from "./Audit.module.css";
import {
  AuditTable,
  CodeValue,
  forAuditRoles,
  Result,
  Screen,
} from "./audit-ui";

function DlqPage() {
  const { t } = useTranslation("audit");
  const [page, setPage] = useState(1);
  const client = useQueryClient();
  const list = useQuery({
    queryKey: ["audit", "dlq", page],
    queryFn: () => auditApi.deadLetters(page),
  });
  const replay = useMutation({
    mutationFn: auditApi.replay,
    onSuccess: () => {
      if (page > 1 && list.data?.items.length === 1) setPage(page - 1);
      return client.invalidateQueries({ queryKey: ["audit"] });
    },
  });
  return (
    <Screen
      title={t("tv6.dlq")}
      refresh={() => void list.refetch()}
      refreshing={list.isFetching && !list.isPending}
    >
      {list.data?.truncated && (
        <Alert type="warning" title={t("tv6.dlqTruncated")} />
      )}
      {replay.isError && <Alert type="error" title={t("tv6.replayError")} />}
      {replay.isSuccess && (
        <Alert
          type="success"
          showIcon
          closable
          onClose={() => replay.reset()}
          title={t("tv6.replaySuccess", { queue: replay.data.queue })}
        />
      )}
      <Result
        pending={list.isPending}
        failed={list.isError}
        retry={() => void list.refetch()}
      >
        <AuditTable<DeadLetter>
          rowKey="id"
          dataSource={list.data?.items}
          pagination={
            list.data && list.data.totalPages > 1
              ? {
                  current: page,
                  pageSize: list.data.limit,
                  total: list.data.total,
                  showSizeChanger: false,
                }
              : false
          }
          onPaginationChange={({ current }) => setPage(current ?? 1)}
          columns={[
            {
              title: t("tv6.queue"),
              dataIndex: "queue",
              render: (value: string) => (
                <span className={styles.code}>{value}</span>
              ),
            },
            {
              title: t("tv6.event"),
              dataIndex: "eventType",
              render: (value) => value ?? "—",
            },
            {
              title: t("tv6.eventId"),
              dataIndex: "eventId",
              render: (value) => <CodeValue value={value} compact />,
            },
            {
              title: t("tv6.attempts"),
              dataIndex: "attempts",
              align: "right",
              render: (value: number) => (
                <Tag color={value >= 3 ? "error" : undefined}>{value}</Tag>
              ),
            },
            {
              title: t("tv6.time"),
              dataIndex: "parkedAt",
              render: (value: string | null) =>
                value ? formatDateTime(value) : "—",
            },
          ]}
          showActions
          customActions={(row) => (
            <>
              <Popconfirm
                title={t("tv6.confirmReplay")}
                onConfirm={() => replay.mutate(row.id)}
                disabled={!row.replayable}
              >
                <Button
                  icon={<RedoOutlined aria-hidden />}
                  loading={replay.isPending && replay.variables === row.id}
                  disabled={!row.replayable || replay.isPending}
                >
                  {t("tv6.replay")}
                </Button>
              </Popconfirm>
              {!row.replayable && <small>{t("tv6.replayUnavailable")}</small>}
            </>
          )}
        />
      </Result>
    </Screen>
  );
}
export default forAuditRoles(["SYSTEM_ADMIN"], DlqPage);

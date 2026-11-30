import { useState } from "react";
import { Alert, Button, Popconfirm, Table } from "antd";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { formatDateTime } from "@/shared/lib/format";
import { auditApi, type DeadLetter } from "./api";
import { forAuditRoles, Result, Screen } from "./audit-ui";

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
    onSuccess: () => client.invalidateQueries({ queryKey: ["audit"] }),
  });
  return (
    <Screen title={t("tv6.dlq")} refresh={() => void list.refetch()}>
      {list.data?.truncated && (
        <Alert type="warning" title={t("tv6.dlqTruncated")} />
      )}
      {replay.isError && <Alert type="error" title={t("tv6.replayError")} />}
      <Result pending={list.isPending} failed={list.isError}>
        <Table<DeadLetter>
          rowKey="id"
          dataSource={list.data?.items}
          locale={{ emptyText: t("tv6.empty") }}
          pagination={{
            current: page,
            pageSize: 20,
            total: list.data?.total,
            onChange: setPage,
            showSizeChanger: false,
          }}
          columns={[
            { title: t("tv6.queue"), dataIndex: "queue" },
            { title: t("tv6.event"), dataIndex: "eventType" },
            { title: t("tv6.attempts"), dataIndex: "attempts" },
            {
              title: t("tv6.time"),
              dataIndex: "parkedAt",
              render: (value: string | null) =>
                value ? formatDateTime(value) : "—",
            },
            {
              title: t("tv6.action"),
              render: (_, row) => (
                <Popconfirm
                  title={t("tv6.confirmReplay")}
                  onConfirm={() => replay.mutate(row.id)}
                  disabled={!row.replayable}
                >
                  <Button disabled={!row.replayable || replay.isPending}>
                    {t("tv6.replay")}
                  </Button>
                </Popconfirm>
              ),
            },
          ]}
        />
      </Result>
    </Screen>
  );
}
export default forAuditRoles(["SYSTEM_ADMIN"], DlqPage);

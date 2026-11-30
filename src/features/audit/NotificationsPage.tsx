import { useState } from "react";
import { Alert, Button, Table, Tag } from "antd";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { formatDateTime } from "@/shared/lib/format";
import { useSession } from "@/shared/auth/session";
import { auditApi, type Notification } from "./api";
import { Result, Screen } from "./audit-ui";

export default function NotificationsPage() {
  const { t } = useTranslation("audit");
  const { user } = useSession();
  const [page, setPage] = useState(1);
  const client = useQueryClient();
  const list = useQuery({
    queryKey: ["audit", "notifications", user?.id, page],
    queryFn: () => auditApi.notifications(page),
  });
  const read = useMutation({
    mutationFn: auditApi.read,
    onSuccess: () => client.invalidateQueries({ queryKey: ["audit"] }),
  });
  return (
    <Screen title={t("tv6.notifications")} refresh={() => void list.refetch()}>
      {read.isError && <Alert type="error" title={t("tv6.readError")} />}
      <Result pending={list.isPending} failed={list.isError}>
        <Table<Notification>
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
            {
              title: t("tv6.event"),
              render: (_, row) =>
                t("tv6.eventNames." + row.type.replace(".", "_"), {
                  defaultValue: row.type,
                }),
            },
            {
              title: t("tv6.record"),
              render: (_, row) => row.subject.resource + " / " + row.subject.id,
            },
            {
              title: t("tv6.time"),
              dataIndex: "createdAt",
              render: (value: string) => formatDateTime(value),
            },
            {
              title: t("tv6.status"),
              render: (_, row) =>
                row.readAt ? (
                  <Tag>{t("tv6.read")}</Tag>
                ) : (
                  <Button
                    onClick={() => read.mutate(row.id)}
                    loading={read.isPending && read.variables === row.id}
                    disabled={read.isPending}
                  >
                    {t("tv6.markRead")}
                  </Button>
                ),
            },
          ]}
        />
      </Result>
    </Screen>
  );
}

import { useState } from "react";
import { Select, Table } from "antd";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { formatDateTime } from "@/shared/lib/format";
import { auditApi, sources, type Source } from "./api";
import { forAuditRoles, Result, Screen } from "./audit-ui";

function ActivityLogPage() {
  const { t } = useTranslation("audit");
  const [page, setPage] = useState(1);
  const [source, setSource] = useState<Source>();
  const entries = useQuery({
    queryKey: ["audit", "entries", page, source],
    queryFn: () => auditApi.list(page, source),
  });
  return (
    <Screen title={t("tv6.entries")} refresh={() => void entries.refetch()}>
      <Select<Source | "*">
        aria-label={t("tv6.source")}
        value={source ?? "*"}
        options={[
          { value: "*", label: t("tv6.all") },
          ...sources.map((value) => ({ value, label: value })),
        ]}
        onChange={(value) => {
          setPage(1);
          setSource(value === "*" ? undefined : value);
        }}
      />
      <Result pending={entries.isPending} failed={entries.isError}>
        <Table
          rowKey={(entry) => entry.source + ":" + entry.id}
          dataSource={entries.data?.items}
          locale={{ emptyText: t("tv6.empty") }}
          pagination={{
            current: page,
            pageSize: 20,
            total: entries.data?.total,
            onChange: setPage,
            showSizeChanger: false,
          }}
          columns={[
            { title: t("tv6.source"), dataIndex: "source" },
            { title: t("tv6.sequence"), dataIndex: "seq" },
            { title: t("tv6.action"), dataIndex: "action" },
            {
              title: t("tv6.record"),
              render: (_, entry) => entry.resource + " / " + entry.recordId,
            },
            {
              title: t("tv6.time"),
              dataIndex: "createdAt",
              render: (value: string) => formatDateTime(value),
            },
          ]}
        />
      </Result>
    </Screen>
  );
}
export default forAuditRoles(["AUDITOR", "ADMIN_AUDITOR"], ActivityLogPage);

import { useMemo, useState } from "react";
import { Button, Select, Tag } from "antd";
import type { DataTableColumn } from "@scw/ui";
import { EyeOutlined } from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { formatDateTime } from "@/shared/lib/format";
import { auditApi, sources, type Entry, type Source } from "./api";
import {
  AuditTable,
  CodeValue,
  DetailDrawer,
  forAuditRoles,
  Result,
  Screen,
} from "./audit-ui";
import styles from "./Audit.module.css";

function ActivityLogPage() {
  const { t } = useTranslation("audit");
  const [page, setPage] = useState(1);
  const [source, setSource] = useState<Source>();
  const [detail, setDetail] = useState<Entry | null>(null);
  const entries = useQuery({
    queryKey: ["audit", "entries", page, source],
    queryFn: () => auditApi.list(page, source),
  });

  const sourceOptions = useMemo(
    () => [
      { value: "*" as const, label: t("tv6.all") },
      ...sources.map((value) => ({ value, label: value })),
    ],
    [t],
  );

  const columns = useMemo<DataTableColumn<Entry>[]>(
    () => [
      {
        title: t("table.columns.activity"),
        dataIndex: "action",
        render: (action: string) =>
          t([`tv6.actions.${action}`, `actionCodes.${action}`], {
            defaultValue: action,
          }),
      },
      {
        title: t("tv6.source"),
        dataIndex: "source",
        render: (value: string) => <Tag>{value}</Tag>,
      },
      { title: t("tv6.sequence"), dataIndex: "seq", align: "right" },
      {
        key: "record",
        title: t("tv6.record"),
        render: (_, entry) => (
          <div className={styles.record}>
            <span>{entry.recordId}</span>
            <small className={styles.muted}>{entry.resource}</small>
          </div>
        ),
      },
      {
        title: t("tv6.time"),
        dataIndex: "createdAt",
        render: (value: string) => formatDateTime(value),
      },
    ],
    [t],
  );

  const items = entries.data?.items;

  return (
    <Screen
      title={t("tv6.entries")}
      refresh={() => void entries.refetch()}
      refreshing={entries.isFetching && !entries.isPending}
    >
      <div className={styles.toolbar}>
        <Select<Source | "*">
          className={styles.sourceFilter}
          aria-label={t("tv6.source")}
          value={source ?? "*"}
          options={sourceOptions}
          onChange={(value) => {
            setPage(1);
            setSource(value === "*" ? undefined : value);
          }}
        />
      </div>
      <Result
        pending={entries.isPending}
        failed={entries.isError}
        retry={() => void entries.refetch()}
      >
        <AuditTable<Entry>
          rowKey={(entry) => entry.source + ":" + entry.id}
          dataSource={items}
          pagination={
            entries.data && entries.data.totalPages > 1
              ? {
                  current: page,
                  pageSize: entries.data.limit,
                  total: entries.data.total,
                  showSizeChanger: false,
                }
              : false
          }
          onPaginationChange={({ current }) => setPage(current ?? 1)}
          columns={columns}
          showActions
          customActions={(entry) => (
            <Button
              type="link"
              icon={<EyeOutlined aria-hidden />}
              onClick={() => setDetail(entry)}
            >
              {t("detail.view")}
            </Button>
          )}
        />
      </Result>
      <DetailDrawer
        title={t("tv6.entryDetails")}
        onClose={() => setDetail(null)}
        items={
          detail && [
            {
              key: "id",
              label: t("detail.entryId"),
              value: <CodeValue value={detail.id} />,
            },
            {
              key: "record",
              label: t("tv6.record"),
              value: <CodeValue value={detail.recordId} />,
            },
            {
              key: "request",
              label: t("auditDetail.requestId"),
              value: <CodeValue value={detail.requestId} />,
            },
            {
              key: "hash",
              label: t("auditDetail.hash"),
              value: <CodeValue value={detail.hash} />,
            },
            {
              key: "previous",
              label: t("tv6.previousHash"),
              value: <CodeValue value={detail.prevHash} />,
            },
          ]
        }
      />
    </Screen>
  );
}
export default forAuditRoles(["AUDITOR", "ADMIN_AUDITOR"], ActivityLogPage);

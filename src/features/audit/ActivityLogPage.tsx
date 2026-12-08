import { useMemo, useState } from "react";
import { Alert, Button, Select, Tag, Tooltip } from "antd";
import { downloadBlob, type DataTableColumn } from "@scw/ui";
import { ApiError } from "@scw/api-client";
import { DownloadOutlined, EyeOutlined } from "@ant-design/icons";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { usePermission } from "@/shared/auth/Can";
import { formatDateTime, formatNumber } from "@/shared/lib/format";
import { auditApi, sources, type Entry, type Source } from "./api";
import { AuditHash } from "./components/AuditHash";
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
  const mayExport = usePermission(["audit:export", "audit-entries:read"]);
  const mayVerify = usePermission("audit-entries:verify");
  const csv = useMutation({
    mutationFn: async (selectedSource?: Source) => {
      const file = await auditApi.exportEntries(selectedSource);
      downloadBlob(file, "audit-entries.csv");
    },
  });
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
          t(
            [
              `tv6.actions.${action}`,
              `actionCodes.${action}`,
              `tv6.eventNames.${action.replaceAll(".", "_")}`,
            ],
            {
              defaultValue: action,
            },
          ),
      },
      {
        title: t("tv6.source"),
        dataIndex: "source",
        render: (value: string, entry) => (
          <div className={styles.record}>
            <span>
              <Tag>{value}</Tag>
            </span>
            {entry.eventSource && entry.eventSource !== value && (
              <small className={styles.muted}>
                {t("tv6.workspace.emitter", { source: entry.eventSource })}
              </small>
            )}
          </div>
        ),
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
        <Tooltip title={mayExport ? undefined : t("tv6.csvDenied")}>
          <Button
            icon={<DownloadOutlined aria-hidden />}
            disabled={!mayExport}
            loading={csv.isPending}
            onClick={() => csv.mutate(source)}
            data-testid="audit-csv-download"
          >
            {t("tv6.csvDownload")}
          </Button>
        </Tooltip>
        {entries.data && (
          <span className={styles.resultCount}>
            {t("tv6.workspace.resultCount", {
              formatted: formatNumber(entries.data.total),
            })}
          </span>
        )}
      </div>
      {csv.isSuccess && (
        <Alert type="success" showIcon title={t("tv6.csvStarted")} />
      )}
      {csv.isError && (
        <Alert
          type="error"
          showIcon
          title={t(
            csv.error instanceof ApiError && csv.error.status === 413
              ? "tv6.csvTooLarge"
              : "tv6.csvFailed",
          )}
        />
      )}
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
              data-testid={`audit-entry-${entry.id}`}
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
            ...(detail.eventSource && detail.eventSource !== detail.source
              ? [
                  {
                    key: "eventSource",
                    label: t("tv6.workspace.emitterLabel"),
                    value: detail.eventSource,
                  },
                ]
              : []),
            {
              key: "request",
              label: t("auditDetail.requestId"),
              value: <CodeValue value={detail.requestId} />,
            },
            {
              key: "hash",
              label: t("auditDetail.hash"),
              value: (
                <AuditHash
                  key={detail.id}
                  value={detail.hash}
                  kind="entry"
                  source={detail.source}
                  sequence={detail.seq}
                />
              ),
            },
            {
              key: "previous",
              label: t("tv6.previousHash"),
              value: (
                <AuditHash
                  key={detail.id}
                  value={detail.prevHash}
                  kind="previous"
                  source={detail.source}
                  sequence={detail.seq}
                />
              ),
            },
            ...(mayVerify
              ? [
                  {
                    key: "verify",
                    label: t("integrity.title"),
                    value: (
                      <Link className={styles.hashLink} to="/integrity">
                        {t("hashCheck.openIntegrity")}
                      </Link>
                    ),
                  },
                ]
              : []),
          ]
        }
      />
    </Screen>
  );
}
export default forAuditRoles(["AUDITOR", "ADMIN_AUDITOR"], ActivityLogPage);

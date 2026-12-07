import { useState } from "react";
import { Alert, Button, Pagination, Tag, Tooltip } from "antd";
import { BellOutlined, CheckOutlined } from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { formatDateTime } from "@/shared/lib/format";
import { useSession } from "@/shared/auth/session";
import { PageState } from "@/shared/ui/PageState";
import { auditApi } from "./api";
import { Result, Screen } from "./audit-ui";
import styles from "./Audit.module.css";

export default function NotificationsPage() {
  const { t } = useTranslation("audit");
  const { user } = useSession();
  const [page, setPage] = useState(1);
  const client = useQueryClient();
  const list = useQuery({
    queryKey: ["notifications", user?.id, "page", page],
    queryFn: () => auditApi.notifications(page),
  });
  const read = useMutation({
    mutationFn: auditApi.read,
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: ["notifications", user?.id] }),
        client.invalidateQueries({ queryKey: ["audit", "overview", user?.id] }),
      ]),
  });
  const items = list.data?.items ?? [];
  return (
    <Screen
      title={t("tv6.notifications")}
      refresh={() => void list.refetch()}
      refreshing={list.isFetching && !list.isPending}
    >
      {read.isError && (
        <Alert type="error" showIcon title={t("tv6.readError")} />
      )}
      <Result
        pending={list.isPending}
        failed={list.isError}
        retry={() => void list.refetch()}
      >
        {items.length ? (
          <ul
            className={styles.inbox}
            aria-label={t("tv6.notifications")}
            data-testid="audit-inbox"
          >
            {items.map((row) => (
              <li
                key={row.id}
                className={
                  row.readAt
                    ? styles.notice
                    : `${styles.notice} ${styles.unread}`
                }
              >
                <span className={styles.noticeIcon}>
                  <BellOutlined aria-hidden />
                </span>
                <div className={styles.noticeBody}>
                  <div className={styles.noticeTitle}>
                    <strong>
                      {t(`tv6.eventNames.${row.type.replaceAll(".", "_")}`, {
                        defaultValue: row.type,
                      })}
                    </strong>
                    <Tag color={row.readAt ? undefined : "processing"}>
                      {t(row.readAt ? "tv6.read" : "tv6.unreadBadge")}
                    </Tag>
                  </div>
                  <Tooltip
                    title={`${row.subject.resource} · ${row.subject.id}`}
                    trigger={["hover", "focus"]}
                  >
                    <span
                      className={`${styles.muted} ${styles.noticeSubject}`}
                      tabIndex={0}
                    >
                      {row.subject.resource} · {row.subject.id}
                    </span>
                  </Tooltip>
                  <time className={styles.muted} dateTime={row.createdAt}>
                    {formatDateTime(row.createdAt)}
                  </time>
                </div>
                {!row.readAt && (
                  <Button
                    icon={<CheckOutlined aria-hidden />}
                    onClick={() => read.mutate(row.id)}
                    loading={read.isPending && read.variables === row.id}
                    disabled={read.isPending}
                  >
                    {t("tv6.markRead")}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <PageState kind="empty" title={t("tv6.emptyNotifications")} />
        )}
        {list.data && list.data.totalPages > 1 && (
          <Pagination
            className={styles.pagination}
            current={page}
            total={list.data.total}
            pageSize={list.data.limit}
            showSizeChanger={false}
            onChange={setPage}
          />
        )}
      </Result>
    </Screen>
  );
}

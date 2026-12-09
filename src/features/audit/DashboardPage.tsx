import {
  ArrowRightOutlined,
  AuditOutlined,
  BellOutlined,
  HistoryOutlined,
  SafetyCertificateOutlined,
  WarningOutlined,
} from "@ant-design/icons";
import { BaseCard, StatisticsCard } from "@scw/ui";
import { useQuery } from "@tanstack/react-query";
import { Tag } from "antd";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { usePermission } from "@/shared/auth/Can";
import { useSession } from "@/shared/auth/session";
import { formatDateTime, formatNumber } from "@/shared/lib/format";
import { auditApi } from "./api";
import { Result, Screen } from "./audit-ui";
import styles from "./Audit.module.css";

const recentActivityLimit = 5;

function RecentActivityPlaceholder() {
  return (
    <ul className={styles.overviewList} aria-hidden="true">
      {Array.from({ length: recentActivityLimit }, (_, index) => (
        <li className={styles.overviewEntry} key={index}>
          <span className={styles.noticeIcon} />
          <span className={styles.record}>
            <span className={styles.placeholderLine} />
            <small className={styles.placeholderLine} />
          </span>
          <span className={styles.entryMeta}>
            <span className={styles.placeholderTag} />
            <span className={styles.placeholderTime} />
          </span>
        </li>
      ))}
    </ul>
  );
}

export default function DashboardPage() {
  const { t } = useTranslation("audit");
  const { user } = useSession();
  const canRead = usePermission("audit-entries:read");
  const canVerify = usePermission("audit-entries:verify");
  const canManageDlq = usePermission("dlq:manage");
  const canReadJournal =
    canRead && (user?.role === "AUDITOR" || user?.role === "ADMIN_AUDITOR");
  const canOpenDlq = user?.role === "SYSTEM_ADMIN" && canManageDlq;
  const stats = useQuery({
    queryKey: ["audit", "overview", user?.id],
    queryFn: auditApi.overview,
  });
  const overviewPending = stats.isPending;
  const showRecent = canReadJournal && stats.data?.auditEntries != null;
  const showRecentCard = canReadJournal && (overviewPending || showRecent);
  const recent = useQuery({
    queryKey: ["audit", "recent", user?.id],
    queryFn: () => auditApi.list(1, undefined, 30),
    enabled: showRecent,
  });
  const recentActivity = recent.data?.items
    .filter(({ action }) => action !== "SYSTEM_WRITE")
    .slice(0, recentActivityLimit);
  const counters = [
    {
      key: "entries",
      value: canReadJournal ? stats.data?.auditEntries : null,
      to: "/audit/entries",
      icon: <AuditOutlined />,
    },
    {
      key: "dlq",
      value: canOpenDlq ? stats.data?.deadLetters : null,
      to: "/audit/dlq",
      icon: <WarningOutlined />,
    },
    {
      key: "unread",
      value: stats.data?.unreadNotifications,
      to: "/audit/notifications",
      icon: <BellOutlined />,
    },
  ];
  const actions = [
    {
      show: canVerify,
      to: "/integrity",
      title: t("tv6.integrity"),
      description: t("tv6.workspace.verifyHint"),
      icon: <SafetyCertificateOutlined />,
    },
    {
      show: canOpenDlq,
      to: "/audit/dlq",
      title: t("tv6.dlq"),
      description: t("tv6.workspace.dlqHint"),
      icon: <WarningOutlined />,
    },
    {
      show: true,
      to: "/audit/notifications",
      title: t("tv6.notifications"),
      description: t("tv6.workspace.notificationsHint"),
      icon: <BellOutlined />,
    },
  ];
  return (
    <Screen
      title={t("tv6.overview")}
      refresh={() => {
        void stats.refetch();
        if (showRecent) void recent.refetch();
      }}
      refreshing={
        (stats.isFetching && !stats.isPending) ||
        (recent.isFetching && !recent.isPending)
      }
    >
      <Result
        pending={false}
        failed={stats.isError}
        retry={() => void stats.refetch()}
      >
        <section
          className={styles.overviewMetrics}
          aria-label={t("tv6.overview")}
          aria-busy={overviewPending}
        >
          <StatisticsCard
            hideCard
            variant="stacked"
            statShadow={false}
            minItemWidth={140}
            data={counters.flatMap(({ key, value, to, icon }) =>
              value === null
                ? []
                : [
                    {
                      key,
                      title: <Link to={to}>{t(`tv6.${key}`)}</Link>,
                      value:
                        value === undefined ? (
                          <span
                            className={styles.placeholderValue}
                            aria-hidden="true"
                          >
                            0
                          </span>
                        ) : (
                          formatNumber(value)
                        ),
                      icon,
                      valueColor:
                        key === "dlq" && value !== undefined && value > 0
                          ? "var(--stat-amber)"
                          : undefined,
                    },
                  ],
            )}
          />
        </section>
      </Result>
      <div
        className={showRecentCard ? styles.overviewGrid : styles.overviewSingle}
      >
        {showRecentCard && (
          <BaseCard
            title={t("tv6.workspace.recent")}
            extra={
              <Link to="/audit/entries">
                {t("tv6.workspace.openJournal")}{" "}
                <ArrowRightOutlined aria-hidden />
              </Link>
            }
          >
            <Result
              pending={false}
              failed={recent.isError}
              retry={() => void recent.refetch()}
            >
              {recent.isPending ? (
                <div aria-busy="true">
                  <RecentActivityPlaceholder />
                </div>
              ) : recentActivity?.length ? (
                <ul
                  className={styles.overviewList}
                  data-testid="audit-overview-recent"
                >
                  {recentActivity.map((entry) => (
                    <li
                      className={styles.overviewEntry}
                      key={`${entry.source}:${entry.id}`}
                    >
                      <span className={styles.noticeIcon} aria-hidden>
                        <HistoryOutlined />
                      </span>
                      <div className={styles.record}>
                        <strong>
                          {t(
                            [
                              `tv6.actions.${entry.action}`,
                              `actionCodes.${entry.action}`,
                              `tv6.eventNames.${entry.action.replaceAll(".", "_")}`,
                            ],
                            { defaultValue: entry.action },
                          )}
                        </strong>
                        <small className={styles.muted}>
                          {entry.resource} · {entry.recordId}
                        </small>
                      </div>
                      <div className={styles.entryMeta}>
                        <Tag>{entry.eventSource ?? entry.source}</Tag>
                        <time
                          className={styles.muted}
                          dateTime={entry.createdAt}
                        >
                          {formatDateTime(entry.createdAt)}
                        </time>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className={styles.muted}>{t("tv6.workspace.noRecent")}</p>
              )}
            </Result>
          </BaseCard>
        )}
        <BaseCard title={t("tv6.workspace.actions")}>
          <ul className={styles.overviewList}>
            {actions
              .filter(({ show }) => show)
              .map(({ to, icon, title, description }) => (
                <li key={to}>
                  <Link className={styles.actionLink} to={to}>
                    <span className={styles.noticeIcon} aria-hidden>
                      {icon}
                    </span>
                    <span className={styles.record}>
                      <strong>{title}</strong>
                      <small className={styles.muted}>{description}</small>
                    </span>
                    <ArrowRightOutlined aria-hidden />
                  </Link>
                </li>
              ))}
          </ul>
        </BaseCard>
      </div>
    </Screen>
  );
}

import { type ReactNode } from "react";
import { Alert, Empty } from "antd";
import { ReloadOutlined, UnorderedListOutlined } from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { StatisticsCard, PageContainer } from "@scw/ui";
import { addVnd } from "@scw/contracts";
import { listPendingTasks } from "@/shared/api/tasks.api";
import { useCurrentUser } from "@/shared/auth/session";
import { AppPage } from "@/shared/layout/AppPage";
import { routeAllowed } from "@/shared/layout/navConfig";
import { formatMoney, formatMonth } from "@/shared/lib/format";
import { ActionBar } from "@/shared/ui/ActionBar";
import { Money } from "@/shared/ui/Money";
import { PageState } from "@/shared/ui/PageState";
import { STAT_TONE } from "@/shared/ui/statTone";
import { SegmentedBar, StackedColumns } from "../components/charts";
import { DueCalendar } from "../components/DueCalendar";
import { WelcomeBanner } from "../components/WelcomeBanner";
import { chartShare, chartTickVnd, getDashboard } from "../api";
import { fillMonths } from "../lib/months";
import styles from "./DashboardPage.module.css";

export default function DashboardPage() {
  const { t } = useTranslation("dashboard");
  const user = useCurrentUser();
  const navigate = useNavigate();
  const canTasks = routeAllowed("/tasks", user.permissions);
  const canReadContracts = routeAllowed(
    "/execution/contracts",
    user.permissions,
  );
  const view = useQuery({
    queryKey: ["dashboard", user.id, canReadContracts],
    queryFn: ({ signal }) => getDashboard(canReadContracts, signal),
    refetchInterval: 30_000,
  });
  const tasks = useQuery({
    queryKey: ["pending-tasks", user.id],
    queryFn: listPendingTasks,
    enabled: canTasks,
  });
  const data = view.data;
  const myTasks = canTasks ? (tasks.data ?? null) : null;
  return (
    <AppPage
      active="home"
      bare
      breadcrumb={[{ label: t("title") }]}
      extra={
        <ActionBar
          actions={[
            ...(canTasks
              ? [
                  {
                    key: "tasks",
                    label: t("banner.source.task"),
                    icon: <UnorderedListOutlined />,
                    pinned: true,
                    onClick: () => navigate("/tasks"),
                  },
                ]
              : []),
            {
              key: "refresh",
              label: t("actions.refresh"),
              icon: <ReloadOutlined />,
              loading: view.isFetching,
              onClick: () => {
                void view.refetch();
                if (canTasks) void tasks.refetch();
              },
            },
          ]}
          moreLabel={t("actions.more")}
        />
      }
    >
      <PageContainer>
        {view.isPending ? (
          <PageState kind="loading" />
        ) : view.isError || !data ? (
          <PageState kind="error" onRetry={() => void view.refetch()} />
        ) : (
          <div className={styles.dashboard} data-testid="dashboard">
            <WelcomeBanner user={user} data={data} tasks={myTasks} />
            {tasks.isError && (
              <Alert type="warning" title={t("btl.taskError")} />
            )}
            <StatisticsCard
              hideCard
              variant="stacked"
              statShadow={false}
              rowGutter={12}
              minItemWidth={140}
              data={[
                ...(data.execution
                  ? [
                      {
                        key: "contracts",
                        title: t("btl.contracts"),
                        value: data.execution.contractCount,
                        onClick: () => navigate("/execution/contracts"),
                      },
                      {
                        key: "value",
                        title: t("btl.contractValue"),
                        value: <Money value={data.execution.contractValue} />,
                      },
                      {
                        key: "milestones",
                        title: t("btl.milestones"),
                        value: data.execution.milestoneCount,
                      },
                      {
                        key: "overdue",
                        title: t("btl.overdue"),
                        value: data.execution.overdue,
                        backgroundColor: STAT_TONE.amber.bg,
                        valueColor: STAT_TONE.amber.value,
                      },
                    ]
                  : []),
                ...(myTasks
                  ? [
                      {
                        key: "tasks",
                        title: t("banner.source.task"),
                        value: myTasks.length,
                        onClick: () => navigate("/tasks"),
                      },
                    ]
                  : []),
                {
                  key: "notices",
                  title: t("btl.unread"),
                  value: data.unread,
                  onClick: () => navigate("/audit/notifications"),
                },
              ]}
            />
            {data.execution && (
              <ExecutionTiles data={data.execution} today={data.today} />
            )}
          </div>
        )}
      </PageContainer>
    </AppPage>
  );
}

function ExecutionTiles({
  data,
  today,
}: {
  data: NonNullable<Awaited<ReturnType<typeof getDashboard>>["execution"]>;
  today: string;
}) {
  const { t } = useTranslation("dashboard");
  const total = addVnd(...data.byMonth.map((month) => month.amountVnd));
  const displayPart = (amount: string) => ({
    value: chartShare(amount, total),
    display: formatMoney(amount, "full"),
  });
  const monthlySeries = [
    { key: "planned", label: t("btl.planned"), color: "var(--viz-c1)" },
  ];
  const months = fillMonths(data.byMonth).map((item) => ({
    key: item.month,
    label: formatMonth(item.month, true),
    title: formatMonth(item.month),
    current: item.month === today.slice(0, 7),
    parts: [{ ...monthlySeries[0], ...displayPart(item.amountVnd) }],
  }));
  const schedule = [
    { state: "OVERDUE", color: "var(--viz-rejected)" },
    { state: "UPCOMING", color: "var(--viz-payable)" },
    { state: "COMPLETED", color: "var(--viz-paid)" },
  ].map(({ state, color }) => ({
    key: state,
    label: t("calendar.state." + state),
    color,
    ...displayPart(
      addVnd(
        ...data.dueItems
          .filter((item) => item.state === state)
          .map((item) => item.amountVnd),
      ),
    ),
  }));
  return (
    <>
      <Alert
        type="info"
        showIcon
        title={t(data.capped ? "btl.capped" : "btl.estimate", {
          count: data.contractCount,
        })}
      />
      <div className={styles.grid}>
        <Tile className={styles.money} title={t("btl.distribution")}>
          {total === "0" ? (
            <Empty description={t("months.empty")} />
          ) : (
            <SegmentedBar
              parts={schedule}
              label={t("btl.distribution")}
              testId="dashboard-money"
            />
          )}
        </Tile>
        <Tile className={styles.months} title={t("months.title")}>
          {months.length ? (
            <StackedColumns
              data={months}
              series={monthlySeries}
              formatAxis={(tick) =>
                formatMoney(chartTickVnd(tick, total), "compact")
              }
              label={t("months.label")}
              height={322}
              testId="dashboard-months"
            />
          ) : (
            <Empty description={t("months.empty")} />
          )}
        </Tile>
        <Tile className={styles.calendar}>
          <DueCalendar items={data.dueItems} today={today} />
        </Tile>
      </div>
    </>
  );
}

function Tile({
  id,
  className,
  title,
  subtitle,
  extra,
  children,
}: {
  id?: string;
  className?: string;
  title?: string;
  subtitle?: string;
  extra?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} className={`${styles.tile} ${className ?? ""}`} data-tile>
      {title ? (
        <header className={styles.tileHead}>
          <div className={styles.tileHeading}>
            <h2 className={styles.tileTitle}>{title}</h2>
            {subtitle ? <p className={styles.tileCaption}>{subtitle}</p> : null}
          </div>
          {extra ? <div className={styles.tileExtra}>{extra}</div> : null}
        </header>
      ) : null}
      <div className={styles.tileBody}>{children}</div>
    </section>
  );
}

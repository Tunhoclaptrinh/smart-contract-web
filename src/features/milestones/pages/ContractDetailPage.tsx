import {
  Profiler,
  useDeferredValue,
  useMemo,
  useState,
  type ProfilerOnRenderCallback,
} from "react";
import { RightOutlined } from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { ApiError } from "@scw/api-client";
import {
  Button,
  Input,
  Segmented,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Typography,
} from "antd";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router-dom";
import { withPermission } from "@/shared/auth/Can";
import { AppPage } from "@/shared/layout/AppPage";
import { formatDate } from "@/shared/lib/format";
import { Money } from "@/shared/ui/Money";
import { PageState } from "@/shared/ui/PageState";
import { Panel } from "@/shared/ui/Panel";
import { SideCard, SideSection, InfoGrid } from "@/shared/ui/SidePanel";
import {
  executionQuery,
  getMilestoneHistory,
  milestoneActionPath,
  shouldVirtualizeMilestoneTable,
  type Execution,
  type Milestone,
} from "../api";
import { AmountsPanel } from "../components/AmountsPanel";
import { ConditionsPanel } from "../components/ConditionsPanel";
import { ContractLifecycleSteps } from "../components/ContractLifecycleSteps";
import { HistoryPanel } from "../components/HistoryPanel";
import { MilestoneJourney } from "../components/MilestoneJourney";
import { SmartContractPanel } from "../components/SmartContractPanel";
import styles from "./ContractDetailPage.module.css";

type MilestoneFilter = "all" | "open" | "done";
const terminal = (row: Milestone) =>
  row.status === "COMPLETED" || row.status === "REJECTED";

const profileMilestones: ProfilerOnRenderCallback = (
  id,
  phase,
  actualDuration,
) => {
  if (import.meta.env.DEV)
    performance.measure(`${id}:${phase}`, {
      start: performance.now() - actualDuration,
      duration: actualDuration,
    });
};

function ContractDetailPage() {
  const { t } = useTranslation(["execution", "domain"]);
  const { contractId = "" } = useParams();
  const result = useQuery(executionQuery(contractId));
  const detail = result.data;
  return (
    <AppPage
      active="execution"
      breadcrumb={[
        { label: t("contracts"), to: "/execution/contracts" },
        { label: detail?.contract.code ?? (contractId || t("contract")) },
      ]}
    >
      {result.isPending && (
        <div style={{ minHeight: 420 }}>
          <PageState kind="loading" />
        </div>
      )}
      {result.isError && (
        <PageState
          kind={
            result.error instanceof ApiError && result.error.status === 404
              ? "notFound"
              : "error"
          }
          onRetry={() => void result.refetch()}
        />
      )}
      {detail && (
        <div className={styles.page}>
          <Typography.Title level={4}>{detail.contract.title}</Typography.Title>
          <Tabs
            className={styles.tabs}
            items={[
              {
                key: "overview",
                label: t("overview"),
                children: (
                  <div className={`${styles.grid} ${styles.workspaceGrid}`}>
                    <Profiler
                      id="execution-milestones"
                      onRender={profileMilestones}
                    >
                      <MilestoneTimeline milestones={detail.milestones} />
                    </Profiler>
                    <ContractSummary contract={detail.contract} />
                  </div>
                ),
              },
              {
                key: "history",
                label: t("history"),
                children: (
                  <Panel className={styles.tabPanel}>
                    <ContractLifecycleSteps contract={detail.contract} />
                    <MilestoneHistory milestones={detail.milestones} />
                  </Panel>
                ),
              },
              {
                key: "smart",
                label: t("smartContract"),
                children: <SmartContractPanel contract={detail.contract} />,
              },
            ]}
          />
        </div>
      )}
    </AppPage>
  );
}

function ContractSummary({ contract }: { contract: Execution }) {
  const { t } = useTranslation(["execution", "domain"]);
  return (
    <aside className={styles.side}>
      <SideCard>
        <SideSection title={t("contract")}>
          <InfoGrid
            items={[
              {
                key: "value",
                label: t("value"),
                value: <Money value={contract.valueVnd} context="full" />,
              },
              { key: "buyer", label: t("buyer"), value: contract.buyer.name },
              {
                key: "supplier",
                label: t("supplier"),
                value: contract.supplier.name,
              },
            ]}
          />
        </SideSection>
      </SideCard>
    </aside>
  );
}

function MilestoneHistory({ milestones }: { milestones: Milestone[] }) {
  const { t } = useTranslation(["execution", "domain"]);
  const [selected, setSelected] = useState(milestones[0]?.id ?? "");
  const history = useQuery({
    queryKey: ["milestone-history", selected],
    queryFn: ({ signal }) => getMilestoneHistory(selected, signal),
    enabled: !!selected,
  });
  if (!milestones.length) return null;
  return (
    <>
      <Select
        aria-label={t("milestone")}
        value={selected}
        onChange={setSelected}
        options={milestones.map((item) => ({
          value: item.id,
          label: `${item.sequence}. ${t(`domain:milestoneType.${item.name}`, { defaultValue: item.name })}`,
        }))}
        style={{ width: "100%", maxWidth: 340, marginTop: 16 }}
      />
      {history.isPending && <PageState kind="loading" />}
      {history.isError && (
        <PageState kind="error" onRetry={() => void history.refetch()} />
      )}
      {history.data && <HistoryPanel entries={history.data} />}
    </>
  );
}

function MilestoneTimeline({ milestones }: { milestones: Milestone[] }) {
  const { t } = useTranslation(["execution", "domain"]);
  const [filter, setFilter] = useState<MilestoneFilter>("all");
  const [search, setSearch] = useState("");
  const term = useDeferredValue(search).trim().toLowerCase();
  const [open, setOpen] = useState(
    () => new Set(milestones.length <= 3 ? milestones.map(({ id }) => id) : []),
  );
  const shown = useMemo(
    () =>
      milestones.filter(
        (row) =>
          (filter === "all" || (filter === "done") === terminal(row)) &&
          (row.name.toLowerCase().includes(term) ||
            String(row.sequence).includes(term)),
      ),
    [filter, milestones, term],
  );
  const virtual = shouldVirtualizeMilestoneTable(shown.length);
  const allOpen = shown.length > 0 && shown.every(({ id }) => open.has(id));
  const toggle = (id: string) =>
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <section className={styles.timelineWrap}>
      {milestones.length > 0 && (
        <>
          <Input.Search
            data-testid="milestone-search"
            aria-label={t("searchMilestones")}
            placeholder={t("searchMilestones")}
            allowClear
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onSearch={setSearch}
          />
          <div className={styles.timelineBar}>
            <Segmented<MilestoneFilter>
              size="small"
              value={filter}
              onChange={setFilter}
              options={(["all", "open", "done"] as const).map((value) => ({
                value,
                label: t(`filter.${value}`),
              }))}
            />
            {!!shown.length && !virtual && (
              <Button
                type="link"
                size="small"
                onClick={() =>
                  setOpen(
                    allOpen ? new Set() : new Set(shown.map(({ id }) => id)),
                  )
                }
              >
                {t(allOpen ? "collapseAll" : "expandAll")}
              </Button>
            )}
          </div>
        </>
      )}
      {virtual ? (
        <Table<Milestone>
          rowKey="id"
          dataSource={shown}
          virtual
          pagination={false}
          scroll={{ x: 740, y: 520 }}
          columns={[
            {
              title: t("milestone"),
              key: "name",
              render: (_, row) =>
                `${row.sequence}. ${t(`domain:milestoneType.${row.name}`, { defaultValue: row.name })}`,
            },
            {
              title: t("due"),
              key: "due",
              render: (_, row) => (row.dueDate ? formatDate(row.dueDate) : "—"),
            },
            {
              title: t("value"),
              key: "value",
              render: (_, row) => (
                <Money value={row.plannedVnd} context="full" />
              ),
            },
            {
              title: t("status.title"),
              key: "status",
              render: (_, row) => <Tag>{t(`status.${row.status}`)}</Tag>,
            },
            {
              title: t("action"),
              key: "action",
              render: (_, row) => (
                <Link to={milestoneActionPath(row.id)}>
                  {t("openWorkspace")}
                </Link>
              ),
            },
          ]}
        />
      ) : shown.length ? (
        <ol className={styles.timeline}>
          {shown.map((row) => (
            <li key={row.id} className={styles.milestone}>
              <div className={styles.rail} aria-hidden>
                <span className={styles.railLine} />
                <span
                  className={`${styles.marker} ${terminal(row) ? styles.markerDone : styles.markerActive}`}
                >
                  {row.sequence}
                </span>
              </div>
              <Panel as="div" className={styles.milestoneCard}>
                <div className={styles.cardHead}>
                  <button
                    type="button"
                    className={styles.nameRow}
                    aria-expanded={open.has(row.id)}
                    onClick={() => toggle(row.id)}
                  >
                    <RightOutlined
                      className={styles.chevron}
                      data-open={open.has(row.id) || undefined}
                      aria-hidden
                    />
                    <b
                      className={styles.name}
                    >{`${row.sequence}. ${t(`domain:milestoneType.${row.name}`, { defaultValue: row.name })}`}</b>
                  </button>
                  <Space wrap>
                    <Tag>{t(`status.${row.status}`)}</Tag>
                    <Money
                      value={row.plannedVnd}
                      context="full"
                      className={styles.amount}
                    />
                  </Space>
                  <div className={styles.foldedLine}>
                    <span className={styles.due}>
                      {row.dueDate ? formatDate(row.dueDate) : "—"}
                    </span>
                    <Link to={milestoneActionPath(row.id)}>
                      {t("openWorkspace")}
                    </Link>
                  </div>
                </div>
                {open.has(row.id) && (
                  <div
                    className={`${styles.cardBody} ${styles.expandedMilestone}`}
                  >
                    <MilestoneJourney milestone={row} />
                    <ConditionsPanel items={row.pending} />
                    <AmountsPanel milestone={row} />
                  </div>
                )}
              </Panel>
            </li>
          ))}
        </ol>
      ) : (
        <Typography.Text type="secondary">{t("noMilestones")}</Typography.Text>
      )}
    </section>
  );
}

export default withPermission(ContractDetailPage, "contracts:read");

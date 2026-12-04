import { useLatestDecision } from "../hooks/useLatestDecision";
import { DecisionReadState } from "../components/DecisionReadState";
import { GuideButton } from "../components/GuideButton";
import { ContractDocuments } from "../components/ContractDocuments";
import { ContractSideLayout } from "../components/ContractSideLayout";
import { PageContainer } from "@scw/ui";
import { ContractLifecycleSteps } from "../components/ContractLifecycleSteps";
import { EvidenceDocumentLink } from "../components/EvidenceDocumentLink";
import { LiquidationPanel } from "../components/LiquidationPanel";
import {
  AmendmentFormModal,
  AmendmentsPanel,
  ContractNotices,
} from "../components/AmendmentsPanel";
import { SmartContractPanel } from "../components/SmartContractPanel";
import { WaitingOnLine } from "../components/PendingItems";
import {
  Button,
  Segmented,
  Space,
  Table,
  Tabs,
  Tag,
  Timeline,
  Tooltip,
  Typography,
} from "antd";
import {
  CheckCircleFilled,
  CloseCircleFilled,
  ExclamationCircleFilled,
  FileSearchOutlined,
  RightOutlined,
  HistoryOutlined,
  SafetyCertificateOutlined,
} from "@ant-design/icons";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import type {
  EventRow,
  MilestoneRow,
  Requirement,
  Side,
  TimelineEntry,
} from "../types";
import { ApiError } from "@scw/api-client";
import {
  withPermission,
  hasPermissions,
  usePermission,
} from "@/shared/auth/Can";
import { Money } from "@/shared/ui/Money";
import { UnavailablePanel } from "../components/UnavailablePanel";
import { AmountsPanel } from "../components/AmountsPanel";
import { ConditionsPanel } from "../components/ConditionsPanel";
import { MilestoneJourney } from "../components/MilestoneJourney";
import { EvidenceViewer } from "../components/EvidenceViewer";
import { HistoryPanel } from "../components/HistoryPanel";
import { ExecutionBinding } from "../components/ExecutionBinding";
import {
  Profiler,
  useDeferredValue,
  useMemo,
  type ProfilerOnRenderCallback,
} from "react";
import { Input, Select } from "antd";
import {
  executionQuery,
  getContractTerms,
  getContractEvidence,
  getContractLifecycle,
  getExecutionSigningSession,
  getMilestoneHistory,
  milestoneActionPath,
  shouldVirtualizeMilestoneTable,
  type Milestone,
  type EvidenceRecord,
} from "../api";
import {
  detailOf,
  milestoneWithDecision,
  type ContractOverview,
  type DetailMilestone,
} from "../lib/detail";
import { useCurrentUser } from "@/shared/auth/session";
import { useDemoMode } from "@/shared/auth/useDemoMode";
import { AppPage } from "@/shared/layout/AppPage";
import { actorName } from "@/shared/lib/domain";
import {
  formatDate,
  formatDateTime,
  formatDecimalString,
  formatMoney,
} from "@/shared/lib/format";
import { initialsOf, organizationInitials } from "@/shared/lib/initials";
import { OriginTag } from "@/shared/ui/DomainTags";
import { ActionBar } from "@/shared/ui/ActionBar";
import { PageState } from "@/shared/ui/PageState";
import { Panel } from "@/shared/ui/Panel";
import { TechnicalDetails, TrackingCode } from "@/shared/ui/TechnicalInfo";
import styles from "./ContractDetailPage.module.css";

type TabKey =
  | "documents"
  | "milestones"
  | "smart"
  | "events"
  | "history"
  | "signing"
  | "amendments"
  | "liquidation"
  | "participants";
type Emphasis = "done" | "attention" | "danger" | "active";

const emphasisOf: Record<string, Emphasis> = {
  ELIGIBLE_FOR_PAYMENT: "done",
  COMPLETED: "done",
  PAID_WITH_PENALTY: "attention",
  ON_HOLD: "attention",
  REJECTED: "danger",
  WAITING_EVIDENCE: "active",
  WAITING_APPROVAL: "active",
  PENDING_EVALUATION: "active",
  PAYMENT_REQUESTED: "active",
};
const markerClass: Record<Emphasis, string> = {
  done: styles.markerDone,
  attention: styles.markerAttention,
  danger: styles.markerDanger,
  active: styles.markerActive,
};
const cardClass: Record<Emphasis, string> = {
  done: "",
  attention: styles.cardAttention,
  danger: styles.cardDanger,
  active: styles.cardActive,
};

/**
 * What the signed-in user can do about a milestone, as a button. A UI hint only: the API checks
 * the same rules again (spec 4.2 and 17) before recording anything.
 */
function actionFor(row: DetailMilestone, permissions: readonly string[]) {
  if (
    row.pending.some(
      (item) => item.kind === "EVIDENCE" && item.state === "BLOCKING",
    ) &&
    hasPermissions(permissions, "evidence:submit")
  )
    return "submit" as const;
  if (
    row.pending.some(
      (item) => item.kind === "APPROVAL" && item.state === "BLOCKING",
    ) &&
    hasPermissions(permissions, "approvals:approve")
  )
    return "approve" as const;
  if (
    row.pending.some(
      (item) => item.kind === "DISPUTE" && item.state === "BLOCKING",
    ) &&
    hasPermissions(permissions, "disputes:read")
  )
    return "dispute" as const;
  return null;
}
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
const participantNames = (data: ContractOverview) =>
  new Map(
    data.participants
      .filter((person) => person.name !== null)
      .map((person) => [person.partyId, person.name!]),
  );

function ContractDetailPage() {
  const { t } = useTranslation("milestones");
  const { t: td } = useTranslation("domain");
  const navigate = useNavigate();
  const contractId = useParams().contractId ?? "";
  // A task can open a tab directly (?tab=amendments for an amendment to review).
  const [search] = useSearchParams();
  const [tab, setTab] = useState<TabKey>(() => {
    const requested = search.get("tab");
    return requested === "amendments" || requested === "liquidation"
      ? requested
      : "milestones";
  });
  const [amending, setAmending] = useState(false);
  const overview = useQuery(executionQuery(contractId));
  const { id: userId } = useCurrentUser();
  const lifecycle = useQuery({
    queryKey: ["contract-lifecycle", userId, contractId],
    queryFn: ({ signal }) => getContractLifecycle(contractId, signal),
    enabled: !!overview.data?.contract.binding,
    refetchInterval: overview.data?.milestones.some(
      ({ status }) => status === "PAYMENT_REQUESTED",
    )
      ? 2000
      : false,
  });
  const terms = useQuery({
    queryKey: ["execution-terms", contractId],
    queryFn: ({ signal }) => getContractTerms(contractId, signal),
    enabled: !!overview.data,
  });
  const data = useMemo(
    () =>
      overview.data
        ? detailOf(overview.data, terms.data ?? null, lifecycle.data)
        : null,
    [overview.data, terms.data, lifecycle.data],
  );
  const contract = data?.contract;
  const lifecyclePanel =
    lifecycle.data && overview.data
      ? {
          ...lifecycle.data,
          contract: {
            id: overview.data.contract.id,
            status: overview.data.contract.lifecycle ?? null,
            endDate: lifecycle.data.effectiveEndDate,
          },
          milestones: overview.data.milestones,
        }
      : undefined;

  return (
    <AppPage
      active="execution"
      breadcrumb={[
        { label: t("execution:contracts"), to: "/execution/contracts" },
        {
          label: contract
            ? `${contract.code} · ${contract.title}`
            : t("detail.breadcrumb", { contractId }),
        },
      ]}
      tags={
        contract ? (
          <>
            <Tag>
              {lifecycle.data?.liquidatedAt
                ? t("domain:contractStatus.LIQUIDATED", {
                    defaultValue: t("liquidation.state.ACCEPTED"),
                  })
                : t(
                    `execution:lifecycle.${contract.status === "CLOSED" ? "closed" : contract.status === "ACTIVE" ? "active" : "unknown"}`,
                  )}
            </Tag>
            {contract.origin ? <OriginTag origin={contract.origin} /> : null}
            {contract.openDispute ? (
              <Tag color="error" style={{ margin: 0 }}>
                {t("detail.disputeFlag")}
              </Tag>
            ) : null}
          </>
        ) : undefined
      }
      extra={
        contract ? (
          // The guide button sits beside this bar, so two more actions already fold.
          <Space wrap>
            <GuideButton topic="contracts" />
            <ActionBar
              testId="contract-actions"
              foldFrom={2}
              actions={[
                ...(contract.status === "AWAITING_SIGNATURE"
                  ? [
                      {
                        key: "signing",
                        label: t("detail.actions.signing"),
                        pinned: true,
                        button: { type: "primary" } as const,
                        onClick: () =>
                          navigate(`/contracts/${contract.id}/signing`),
                      },
                    ]
                  : []),
                ...(contract.signing
                  ? [
                      {
                        key: "verify",
                        disabled: true,
                        label: t("detail.actions.verify"),
                        icon: <SafetyCertificateOutlined />,
                        onClick: () => navigate(`/verify/${contract.id}`),
                        testId: "contract-verify",
                      },
                    ]
                  : []),
                ...(data?.canProposeAmendment
                  ? [
                      {
                        key: "amend",
                        label: t("amendments.propose"),
                        onClick: () => setAmending(true),
                        testId: "contract-amend",
                      },
                    ]
                  : []),
                {
                  key: "activity",
                  label: `${t("detail.actions.activity")} · ${t("restore.unavailableShort")}`,
                  icon: <HistoryOutlined />,
                  disabled: true,
                  onClick: () =>
                    navigate(
                      `/audit/entries?contract=${encodeURIComponent(contract.id)}`,
                    ),
                  testId: "contract-activity",
                },
              ]}
            />
          </Space>
        ) : undefined
      }
      contentClassName={styles.page}
    >
      {overview.isPending ? <PageState kind="loading" /> : null}
      {overview.isError ? (
        <PageState
          kind={
            overview.error instanceof ApiError && overview.error.status === 404
              ? "notFound"
              : "error"
          }
          onRetry={() => void overview.refetch()}
        />
      ) : null}
      {data && contract ? (
        <PageContainer>
          <ContractNotices
            notices={data.notices ?? []}
            onAmend={
              data.canProposeAmendment ? () => setAmending(true) : undefined
            }
            onLiquidate={
              data.canProposeLiquidation
                ? () => setTab("liquidation")
                : undefined
            }
          />
          {lifecyclePanel && (
            <AmendmentFormModal
              open={amending}
              data={lifecyclePanel}
              onClose={() => setAmending(false)}
              onSubmitted={() => setTab("amendments")}
            />
          )}
          <Tabs
            className={styles.tabs}
            items={(
              [
                "documents",
                "milestones",
                "smart",
                "events",
                "history",
                "signing",
                "amendments",
                "liquidation",
                "participants",
              ] as TabKey[]
            ).map((key) => ({
              key,
              label:
                key === "events" && !data.events
                  ? t("restore.eventsTab")
                  : key === "amendments" && !data.amendments
                    ? t("restore.amendmentsTab")
                    : t(`detail.tabs.${key}`, {
                        count:
                          key === "events"
                            ? (data.events?.length ?? "—")
                            : key === "milestones"
                              ? data.milestones.length
                              : key === "amendments"
                                ? (data.amendments?.length ?? "—")
                                : 0,
                      }),
            }))}
            activeKey={tab}
            onChange={(key) => setTab(key as TabKey)}
          />
          {tab === "documents" ? (
            <ContractDocuments contractId={contract.id} />
          ) : null}
          {tab === "milestones" ? (
            <ContractSideLayout contractId={contract.id}>
              <div className={styles.grid}>
                <div className={styles.sidebar}>
                  <PaymentOverview data={data} />
                  <Panel className={`${styles.sideCard} ${styles.people}`}>
                    <h2>{t("detail.terms.title")}</h2>
                    <TermRow
                      label={t("execution:buyer")}
                      value={contract.buyer.name}
                    />
                    <TermRow
                      label={t("execution:supplier")}
                      value={contract.supplier.name}
                    />
                    <TermRow
                      label={t("detail.terms.policy")}
                      value={
                        contract.approvalPolicy
                          ? td(`policy.${contract.approvalPolicy}`)
                          : t("restore.unavailableShort")
                      }
                    />
                    <TermRow
                      label={t("detail.terms.period")}
                      value={
                        contract.startDate && contract.endDate
                          ? `${formatDate(contract.startDate)} – ${formatDate(contract.endDate)}`
                          : t("restore.unavailableShort")
                      }
                    />
                    <TermRow
                      label={t("detail.terms.penalty")}
                      value={
                        data.graceDays === null
                          ? t("restore.unavailableShort")
                          : t("detail.terms.penaltyValue", {
                              grace: data.graceDays,
                              rate: data.penaltyRatePct,
                              cap: data.maxPenaltyPct,
                            })
                      }
                    />
                    {data.paymentTermDays !== null ? (
                      <TermRow
                        label={t("detail.terms.payment")}
                        value={t("detail.terms.paymentValue", {
                          days: data.paymentTermDays,
                          rate: formatDecimalString(
                            data.latePaymentRatePct ?? "",
                          ),
                        })}
                      />
                    ) : null}
                    <TechnicalDetails
                      items={[
                        {
                          key: "workflow",
                          label: t("detail.terms.workflow"),
                          value:
                            data.workflowName ??
                            (data.workflowTemplate
                              ? td(`workflow.${data.workflowTemplate}`, {
                                  defaultValue: data.workflowTemplate,
                                })
                              : t("restore.unavailableShort")),
                        },
                        {
                          key: "ruleSet",
                          label: t("detail.terms.ruleSet"),
                          value: data.ruleSetId
                            ? `${td(`ruleSet.${data.ruleSetId}`, { defaultValue: data.ruleSetId })} · ${data.ruleSetId} · ${data.source.contract.binding?.ruleSetVersion ?? data.terms?.ruleSetVersion ?? "—"}`
                            : t("restore.unavailableShort"),
                        },
                      ]}
                    />
                  </Panel>
                </div>
                {data.milestones.length ? (
                  <Profiler
                    id="execution-milestones"
                    onRender={profileMilestones}
                  >
                    <MilestoneTimeline
                      milestones={data.milestones}
                      contractId={contract.id}
                    />
                  </Profiler>
                ) : (
                  <Panel className={styles.tabPanel}>
                    <div className={styles.panelBody}>
                      <p className={styles.empty}>{t("detail.noMilestones")}</p>
                    </div>
                  </Panel>
                )}
              </div>
            </ContractSideLayout>
          ) : null}
          {tab === "events" && data.events ? (
            <EventsTable
              events={data.events ?? []}
              milestones={data.milestones}
              people={participantNames(data)}
            />
          ) : null}
          {tab === "events" && !data.events ? (
            <ExecutionEventsTable milestones={data.source.milestones} />
          ) : null}
          {tab === "history" ? (
            <Panel className={styles.tabPanel}>
              <ContractLifecycleSteps
                lifecycle={data.lifecycle ?? undefined}
                contract={data.source.contract}
              />
              <MilestoneHistory milestones={data.source.milestones} />
            </Panel>
          ) : null}
          {tab === "history" && data.timeline ? (
            <HistoryTimeline
              entries={data.timeline}
              milestones={data.milestones}
              people={participantNames(data)}
            />
          ) : null}
          {tab === "smart" ? (
            <SmartContractPanel
              contractId={contract.id}
              contract={data.source.contract}
            />
          ) : null}
          {tab === "signing" ? (
            <>
              <SigningPanel data={data} />
              <ExecutionBinding contract={data.source.contract} />
            </>
          ) : null}
          {tab === "liquidation" ? (
            <LiquidationPanel data={lifecyclePanel} />
          ) : null}
          {tab === "amendments" ? (
            <AmendmentsPanel
              data={lifecyclePanel}
              onPropose={() => setAmending(true)}
            />
          ) : null}
          {tab === "participants" ? (
            <Panel className={styles.tabPanel}>
              <div className={styles.panelBody}>
                <ParticipantRows data={data} />
              </div>
            </Panel>
          ) : null}
        </PageContainer>
      ) : null}
    </AppPage>
  );
}

/** A term reads as a sentence, so the label sits above its value instead of squeezing beside it. */
function TermRow({ label, value }: { label: string; value: string }) {
  return (
    <div className={styles.termRow}>
      <span className={styles.paymentLabel}>{label}</span>
      <b className={styles.termValue}>{value}</b>
    </div>
  );
}

function RequirementChip({ requirement }: { requirement: Requirement }) {
  const { t } = useTranslation("milestones");
  const { t: td } = useTranslation("domain");
  const icon =
    requirement.state === "VALID" ? (
      <CheckCircleFilled />
    ) : requirement.state === "UNAUTHORIZED" ? (
      <ExclamationCircleFilled />
    ) : (
      <CloseCircleFilled />
    );
  const color =
    requirement.state === "VALID"
      ? "success"
      : requirement.state === "UNAUTHORIZED"
        ? "error"
        : "default";
  return (
    <Tooltip
      title={t(`detail.requirement.${requirement.state}`, {
        side: td(`side.${requirement.side}`),
        at: requirement.at ? formatDateTime(requirement.at) : "",
        id: requirement.eventId ?? "",
      })}
    >
      <Tag icon={icon} color={color} style={{ margin: 0 }}>
        {td(`eventType.${requirement.eventType}`)}
      </Tag>
    </Tooltip>
  );
}

/** Milestones shown expanded when there are few; past that, only those that need something. */
const OPEN_ALL_UP_TO = 3;
type MilestoneFilter = "all" | "open" | "done";

/**
 * The contract's milestones as a timeline. With more than a few, finished milestones fold to one
 * line (status, due date, amount and the action stay visible); a filter and "expand all" keep a
 * long contract readable without hiding anything.
 */
function MilestoneTimeline({
  milestones,
  contractId,
}: {
  milestones: DetailMilestone[];
  contractId: string;
}) {
  const { t } = useTranslation("milestones");
  const navigate = useNavigate();
  const done = (row: DetailMilestone) =>
    row.status === "COMPLETED" || row.status === "REJECTED";
  const [filter, setFilter] = useState<MilestoneFilter>("all");
  const [open, setOpen] = useState<Set<string>>(
    () =>
      new Set(
        milestones
          .filter(() => milestones.length <= OPEN_ALL_UP_TO)
          .map((row) => row.id),
      ),
  );
  const [search, setSearch] = useState("");
  const term = useDeferredValue(search).trim().toLowerCase();
  const finished = milestones.filter(done).length;
  const shown = milestones.filter(
    (row) =>
      (filter === "all" || (filter === "done") === done(row)) &&
      (row.name.toLowerCase().includes(term) ||
        String(row.sequence).includes(term)),
  );
  const virtual = shouldVirtualizeMilestoneTable(shown.length);
  const allOpen = shown.every((row) => open.has(row.id));
  const toggle = (id: string) =>
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  return (
    <div className={styles.timelineWrap}>
      <Input.Search
        data-testid="milestone-search"
        aria-label={t("execution:searchMilestones")}
        placeholder={t("execution:searchMilestones")}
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
          options={[
            {
              value: "all",
              label: t("detail.timeline.all", { count: milestones.length }),
            },
            {
              value: "open",
              label: t("detail.timeline.open", {
                count: milestones.length - finished,
              }),
            },
            {
              value: "done",
              label: `${t("execution:filter.done")} (${finished})`,
            },
          ]}
          data-testid="milestone-filter"
        />
        <Button
          type="link"
          size="small"
          onClick={() =>
            setOpen(allOpen ? new Set() : new Set(shown.map((row) => row.id)))
          }
          disabled={virtual || !shown.length}
          data-testid="milestone-toggle-all"
        >
          {allOpen
            ? t("detail.timeline.collapseAll")
            : t("detail.timeline.expandAll")}
        </Button>
      </div>
      {virtual ? (
        <Table<DetailMilestone>
          rowKey="id"
          dataSource={shown}
          virtual
          pagination={false}
          scroll={{ x: 740, y: 520 }}
          columns={[
            {
              key: "name",
              title: t("execution:milestone"),
              render: (_, row) => `${row.sequence}. ${row.name}`,
            },
            {
              key: "due",
              title: t("execution:due"),
              render: (_, row) => (row.dueDate ? formatDate(row.dueDate) : "—"),
            },
            {
              key: "value",
              title: t("execution:value"),
              render: (_, row) => (
                <Money value={row.plannedVnd} context="full" />
              ),
            },
            {
              key: "status",
              title: t("execution:status.title"),
              render: (_, row) => <MilestoneDecisionStatus milestone={row} />,
            },
            {
              key: "action",
              title: t("execution:action"),
              render: (_, row) => (
                <Button
                  type="link"
                  onClick={() => navigate(milestoneActionPath(row.id))}
                >
                  {t("execution:openWorkspace")}
                </Button>
              ),
            },
          ]}
        />
      ) : shown.length ? (
        <ol className={styles.timeline}>
          {shown.map((row, index) => (
            <MilestoneItem
              key={row.id}
              row={row}
              contractId={contractId}
              isLast={index === shown.length - 1}
              open={open.has(row.id)}
              onToggle={() => toggle(row.id)}
            />
          ))}
        </ol>
      ) : (
        <p className={styles.empty}>{t("execution:noMilestones")}</p>
      )}
    </div>
  );
}

function MilestoneItem({
  row: sourceRow,
  contractId,
  isLast,
  open,
  onToggle,
}: {
  row: DetailMilestone;
  contractId: string;
  isLast: boolean;
  open: boolean;
  onToggle: () => void;
}) {
  const { t } = useTranslation("milestones");
  const { t: tl } = useTranslation("milestones", { keyPrefix: "detailLite" });
  const { t: td } = useTranslation("domain");
  const navigate = useNavigate();
  const user = useCurrentUser();
  const latest = useLatestDecision(sourceRow.id);
  const evaluation = latest.data ?? undefined;
  const row = milestoneWithDecision(sourceRow, evaluation);
  const emphasis = emphasisOf[row.status] ?? "active";
  const action = actionFor(row, user.permissions);
  const decisionPath = `/contracts/${encodeURIComponent(contractId)}/milestones/${row.sequence}/decision`;
  const actionPath =
    action === "submit"
      ? `/submissions/${encodeURIComponent(contractId)}/${row.sequence}`
      : action === "approve"
        ? milestoneActionPath(row.id)
        : action === "dispute"
          ? `/contracts/${encodeURIComponent(contractId)}/milestones/${row.sequence}/dispute`
          : decisionPath;

  return (
    <li className={styles.milestone} data-testid="milestone-item">
      <div className={styles.rail}>
        {isLast ? null : <span className={styles.railLine} />}
        <span className={`${styles.marker} ${markerClass[emphasis]}`}>
          {emphasis === "done"
            ? "✓"
            : emphasis === "attention" || emphasis === "danger"
              ? "!"
              : row.sequence}
        </span>
      </div>
      <Panel
        as="div"
        className={`${styles.milestoneCard} ${cardClass[emphasis]}`}
      >
        <div className={styles.cardHead} data-testid="milestone-head">
          <div className={styles.nameRow}>
            {" "}
            <button
              type="button"
              className={styles.nameRow}
              aria-expanded={open}
              onClick={onToggle}
            >
              <RightOutlined
                className={styles.chevron}
                data-open={open || undefined}
                aria-hidden
              />
              <b className={styles.name}>
                {td("milestoneNo", { no: row.sequence })} ·{" "}
                {td(`milestoneType.${row.name}`, { defaultValue: row.name })}
              </b>
            </button>
            <Tag>
              {t(`execution:status.${row.status}`, {
                defaultValue: row.status,
              })}
            </Tag>
            <TrackingCode code={row.id} />
          </div>
          <div className={styles.amountBlock}>
            <b className={styles.amount}>
              <Money value={row.plannedVnd} context="full" />
            </b>
            <span className={styles.amountUnit}>{t("restore.currency")}</span>
          </div>
          {open ? null : (
            <div className={styles.foldedLine}>
              <span className={styles.due}>
                {row.dueDate
                  ? tl("due", { due: formatDate(row.dueDate) })
                  : t("detail.milestone.noDue")}{" "}
                ·{" "}
                {evaluation
                  ? td(`decision.${evaluation.decision}`)
                  : latest.isSuccess && latest.data === null
                    ? t("liveDecision.notEvaluated")
                    : t("restore.unavailableShort")}
              </span>
              {action ? (
                <Button
                  type="primary"
                  size="small"
                  onClick={(event) => {
                    event.stopPropagation();
                    navigate(actionPath);
                  }}
                  data-testid={`milestone-action-${action}`}
                >
                  {t(`detail.milestone.action.${action}`)}
                </Button>
              ) : null}
            </div>
          )}
        </div>
        {open ? (
          <div className={styles.cardBody}>
            <div className={styles.info}>
              <DecisionReadState
                denied={!latest.permitted}
                error={latest.error}
                empty={latest.isSuccess && latest.data === null}
                retry={
                  latest.permitted ? () => void latest.refetch() : undefined
                }
              />
              <div className={styles.meta}>
                <span className={styles.due}>
                  {row.dueDate
                    ? tl("due", { due: formatDate(row.dueDate) })
                    : t("detail.milestone.noDue")}
                  {row.completedAt && emphasis !== "done"
                    ? ` · ${t("detail.milestone.completed", { at: formatDate(row.completedAt) })}`
                    : ""}
                </span>
                {row.requirements?.map((requirement) => (
                  <RequirementChip
                    key={requirement.eventType}
                    requirement={requirement}
                  />
                ))}
                {row.approvalRequired ? (
                  <Tag
                    color={
                      (row.validApprovals ?? 0) >= (row.quorum ?? 0)
                        ? "success"
                        : "processing"
                    }
                    style={{ margin: 0 }}
                  >
                    {t("detail.milestone.approvals", {
                      done: row.validApprovals,
                      quorum: row.quorum,
                    })}
                  </Tag>
                ) : null}
              </div>
              <div className={styles.fact}>
                <span className={styles.factLabel}>
                  {t("detail.milestone.reason")}{" "}
                </span>
                <b>
                  {row.reasonCode
                    ? td(`reason.${row.reasonCode}`, {
                        defaultValue: t("restore.unavailableShort"),
                      })
                    : t("restore.unavailableShort")}
                </b>
              </div>
              {(row.decision === "RELEASE" || row.decision === "PENALTY") &&
              row.payableVnd !== row.plannedVnd ? (
                <div className={styles.fact}>
                  <span className={styles.factLabel}>
                    {t("detail.milestone.payable")}{" "}
                  </span>
                  <b>
                    <Money value={row.payableVnd} context="full" />
                  </b>
                  {row.decision === "PENALTY" ? (
                    <Typography.Text type="warning">
                      {" "}
                      ·{" "}
                      {t("detail.milestone.penalty", {
                        penalty: row.penaltyVnd
                          ? formatMoney(row.penaltyVnd, "full")
                          : "—",
                        days: row.daysLate,
                      })}
                    </Typography.Text>
                  ) : null}
                </div>
              ) : null}
              <div className={styles.fact}>
                <span className={styles.factLabel}>
                  {t("detail.milestone.next")}{" "}
                </span>
                <WaitingOnLine
                  contractId={contractId}
                  sequence={row.sequence}
                  waitingOn={row.waitingOn ?? []}
                  fallback={
                    <ConditionsPanel
                      items={row.pending}
                      evaluation={evaluation}
                    />
                  }
                />
              </div>
              <MilestoneJourney milestone={row} evaluation={evaluation} />
              <AmountsPanel
                milestone={row}
                evaluation={evaluation}
                trace={evaluation?.trace}
              />
            </div>
            <div className={styles.side}>
              <Space size={6} wrap>
                {action ? (
                  <Button
                    type="primary"
                    size="small"
                    onClick={() => navigate(actionPath)}
                    data-testid={`milestone-action-${action}`}
                  >
                    {t(`detail.milestone.action.${action}`)}
                  </Button>
                ) : null}
                <Tooltip title={t("detail.milestone.trace")}>
                  <Button
                    size="small"
                    icon={<FileSearchOutlined />}
                    aria-label={t("detail.milestone.trace")}
                    onClick={() => navigate(decisionPath)}
                    data-testid="milestone-trace"
                  />
                </Tooltip>
              </Space>
              <Button
                size="small"
                onClick={() => navigate(milestoneActionPath(row.id))}
              >
                {t("execution:openWorkspace")}
              </Button>
            </div>
          </div>
        ) : null}
      </Panel>
    </li>
  );
}

function PaymentOverview({ data }: { data: ContractOverview }) {
  const { t } = useTranslation("milestones");
  const totals = data.totals;
  const value = BigInt(totals.valueVnd);
  const width = (amount: string | null) =>
    value > 0n
      ? `${Number((BigInt(amount ?? "0") * 10000n) / value) / 100}%`
      : "0%";
  const rows: Array<[string, string | null, string?]> = [
    [t("detail.payment.contractValue"), totals.valueVnd],
    [t("detail.payment.eligible"), totals.eligibleVnd, styles.paymentSettled],
    [t("detail.payment.penalty"), totals.penaltyVnd, styles.paymentPenalty],
    [t("detail.payment.held"), totals.heldVnd],
    [t("detail.payment.rejected"), totals.rejectedVnd],
    [t("detail.payment.transferred"), totals.paidVnd],
  ];
  return (
    <Panel className={`${styles.sideCard} ${styles.payment}`}>
      <h2>{t("detail.payment.title")}</h2>
      {rows.map(([label, value, className]) => (
        <div key={label} className={styles.paymentRow}>
          <span className={styles.paymentLabel}>{label}</span>
          <b className={`${styles.paymentValue} ${className ?? ""}`}>
            <Money value={value} context="full" />
          </b>
        </div>
      ))}
      <div
        className={styles.bar}
        role="img"
        aria-label={t("detail.payment.progressAria")}
      >
        <span
          className={styles.barSettled}
          style={{ width: width(totals.paidVnd) }}
        />
        <span
          className={styles.barPenalty}
          style={{ width: width(totals.penaltyVnd) }}
        />
      </div>
      <div className={styles.unit}>
        {t(
          totals.eligibleVnd === null
            ? "restore.paymentUnavailable"
            : "restore.paymentCalculated",
        )}
      </div>
    </Panel>
  );
}

/** Activity history in back-office form: when, who, what, on which milestone and the note given. */
function EventsTable({
  events,
  milestones,
  people,
}: {
  events: EventRow[];
  milestones: Pick<MilestoneRow, "id" | "sequence">[];
  people: ReadonlyMap<string, string>;
}) {
  const { t } = useTranslation("milestones");
  const { t: td } = useTranslation("domain");
  const sequenceOf = new Map(milestones.map((m) => [m.id, m.sequence]));
  const types = [...new Set(events.map((e) => e.type))];
  return (
    <Panel className={styles.tabPanel}>
      <div className={styles.panelBody}>
        <Table<EventRow>
          size="small"
          rowKey="id"
          dataSource={[...events].reverse()}
          pagination={{ pageSize: 10, hideOnSinglePage: true }}
          scroll={{ x: "max-content" }}
          columns={[
            {
              key: "at",
              title: t("detail.events.at"),
              render: (_, e) => formatDateTime(e.at),
              sorter: (a, b) => a.at.localeCompare(b.at),
            },
            {
              key: "actor",
              title: t("detail.events.actor"),
              render: (_, e) => (
                <>
                  <div>{e.recordedBy ?? actorName(td, e.actor, people)}</div>
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    {e.actor.type ? td(`partyType.${e.actor.type}`) : ""}
                  </Typography.Text>
                </>
              ),
            },
            {
              key: "type",
              title: t("detail.events.type"),
              filters: types.map((type) => ({
                text: td(`eventType.${type}`),
                value: type,
              })),
              onFilter: (value, e) => e.type === value,
              render: (_, e) => (
                <Space size={4} wrap>
                  <Typography.Text strong>
                    {td(`eventType.${e.type}`)}
                  </Typography.Text>
                  <Tag style={{ margin: 0 }}>
                    {td(`eventStatus.${e.status}`)}
                  </Tag>
                </Space>
              ),
            },
            {
              key: "milestone",
              title: t("detail.events.milestone"),
              render: (_, e) =>
                td("milestoneNo", { no: sequenceOf.get(e.milestoneId) ?? "?" }),
            },
            {
              key: "note",
              title: t("detail.events.note"),
              // Only what a person wrote; organiser rows carry no user note.
              render: (_, e) => (e.origin === "APP" && e.note) || "—",
            },
            {
              key: "document",
              title: t("detail.events.document"),
              render: (_, e) => <EvidenceDocumentLink event={e} />,
            },
          ]}
        />
      </div>
    </Panel>
  );
}

function HistoryTimeline({
  entries,
  milestones,
  people,
}: {
  entries: TimelineEntry[];
  milestones: Pick<MilestoneRow, "id" | "sequence">[];
  people: ReadonlyMap<string, string>;
}) {
  const { t } = useTranslation("milestones");
  const { t: td } = useTranslation("domain");
  const sequenceOf = new Map(milestones.map((m) => [m.id, m.sequence]));
  const sorted = [...entries].sort((a, b) => b.at.localeCompare(a.at));
  return (
    <Panel className={styles.tabPanel}>
      <div className={styles.panelBody}>
        <Timeline
          items={sorted.slice(0, 200).map((entry) =>
            entry.kind === "EVENT"
              ? {
                  key: entry.event.id,
                  color: entry.event.origin === "DATA_PACK" ? "blue" : "green",
                  children: (
                    <>
                      <Typography.Text type="secondary">
                        {formatDateTime(entry.at)}
                      </Typography.Text>{" "}
                      <b>{td(`eventType.${entry.event.type}`)}</b>{" "}
                      {t("detail.history.byParty", {
                        actor:
                          entry.event.recordedBy ??
                          actorName(td, entry.event.actor, people),
                        milestone: td("milestoneNo", {
                          no: sequenceOf.get(entry.event.milestoneId) ?? "?",
                        }),
                      })}
                    </>
                  ),
                }
              : {
                  key: entry.change.id,
                  color:
                    entry.change.to.decision === "REJECT"
                      ? "red"
                      : entry.change.to.decision === "HOLD"
                        ? "orange"
                        : "green",
                  children: (
                    <>
                      <Typography.Text type="secondary">
                        {formatDateTime(entry.at)}
                      </Typography.Text>{" "}
                      <b>
                        {td("milestoneNo", {
                          no: sequenceOf.get(entry.change.milestoneId) ?? "?",
                        })}
                      </b>
                      :{" "}
                      {entry.change.from
                        ? `${td(`status.${entry.change.from.status}`)} → `
                        : ""}
                      <b>{td(`status.${entry.change.to.status}`)}</b> (
                      {td(`reason.${entry.change.to.reasonCode}`)}) ·{" "}
                      <Typography.Text type="secondary">
                        {td(`trigger.${entry.change.trigger.kind}`)}
                      </Typography.Text>
                    </>
                  ),
                },
          )}
        />
      </div>
    </Panel>
  );
}

function SigningPanel({ data }: { data: ContractOverview }) {
  const { t } = useTranslation("milestones");
  const { t: td } = useTranslation("domain");
  const { t: ts } = useTranslation("signing");
  const user = useCurrentUser();
  const mayVerify = usePermission("signing:verify");
  const contractId = data.source.contract.id;
  const live = useQuery({
    queryKey: ["execution-signing", user.id, contractId],
    enabled: mayVerify && !data.signing,
    queryFn: ({ signal }) => getExecutionSigningSession(contractId, signal),
    retry: false,
  });
  const steps = live.data?.steps.map((step) => ({
    ...step,
    signerTitle: undefined,
    organizationName:
      step.party === "BUYER"
        ? data.source.contract.buyer.name
        : data.source.contract.supplier.name,
  }));
  const signing =
    data.signing ??
    (steps
      ? {
          steps,
          signed: steps.filter(({ status }) => status === "SIGNED").length,
          total: steps.length,
        }
      : undefined);
  // The Data Pack signing date can differ from when the last signature was recorded; show both.
  const completedAt =
    signing && signing.signed === signing.total
      ? signing.steps
          .map((s) => s.signedAt ?? "")
          .sort()
          .at(-1)
      : undefined;
  return (
    <Panel className={styles.tabPanel}>
      <div className={styles.panelBody}>
        {signing ? (
          <>
            <h2 style={{ marginBottom: 12 }}>
              {t("detail.signing.title", {
                signed: signing.signed,
                total: signing.total,
              })}
            </h2>
            {data.contract.signingDate &&
            completedAt &&
            completedAt.slice(0, 10) !== data.contract.signingDate ? (
              <Typography.Paragraph
                type="secondary"
                data-testid="signing-dates"
              >
                {t("detail.signing.dates", {
                  document: formatDate(data.contract.signingDate),
                  completed: formatDate(completedAt),
                })}
              </Typography.Paragraph>
            ) : null}
            {signing.steps.map((step) => (
              <div key={step.stepNo} className={styles.person}>
                <span className={styles.avatar}>{step.stepNo}</span>
                <div className={styles.personInfo}>
                  <b>{step.signerName}</b>
                  <div className={styles.personRole}>
                    {[
                      step.signerTitle ?? td(`side.${step.party}`),
                      step.organizationName,
                    ].join(" · ")}
                  </div>
                </div>
                <Tag
                  color={
                    step.status === "SIGNED"
                      ? "success"
                      : step.status === "CURRENT"
                        ? "processing"
                        : "default"
                  }
                >
                  {step.status === "SIGNED" && step.signedAt
                    ? `${formatDateTime(step.signedAt)} · ${step.method ? ts(`method.${step.method}.name`) : ""}`
                    : t(`detail.signing.state.${step.status}`)}
                </Tag>
              </div>
            ))}
          </>
        ) : (
          <UnavailablePanel featureKey="signing" />
        )}
      </div>
    </Panel>
  );
}

/** One row per organisation or person, with every responsibility they hold on this contract. */
function ParticipantRows({ data }: { data: ContractOverview }) {
  const { t } = useTranslation("milestones");
  const { t: td } = useTranslation("domain");
  const { t: tc } = useTranslation("common");
  const demo = useDemoMode();
  const steps = data.signing?.steps ?? [];
  const organizationOf = (side: Side) =>
    side === "BUYER" ? data.contract.buyer.name : data.contract.supplier.name;
  return (
    <>
      {data.participants.map((person) => {
        const signs = person.email
          ? steps.filter((step) => step.signerEmail === person.email)
          : [];
        const role = person.approvalRole
          ? t("detail.participants.approves", {
              role: td(`approvalRole.${person.approvalRole}`, {
                defaultValue: t("restore.unavailableShort"),
              }),
            })
          : person.role
            ? tc(`roles.${person.role}.name`)
            : null;
        const line = person.personName
          ? [
              signs[0]?.signerTitle,
              organizationOf(person.side),
              demo ? person.email : null,
            ]
          : [td(`side.${person.side}`)];
        return (
          <div
            key={`${person.kind}-${person.partyId}`}
            className={styles.person}
            data-testid="participant"
          >
            <span className={styles.avatar}>
              {person.personName
                ? initialsOf(person.personName)
                : organizationInitials(person.name ?? "")}
            </span>
            <div className={styles.personInfo}>
              <b>
                {person.personName ?? person.name ?? (
                  <>
                    <TrackingCode code={person.partyId} /> ·{" "}
                    {t("restore.nameUnavailable")}
                  </>
                )}
              </b>
              <div className={styles.personRole}>
                {line.filter(Boolean).join(" · ")}
              </div>
            </div>
            <Space size={4} wrap>
              {person.personName && role ? (
                <Tag color="blue" style={{ margin: 0 }}>
                  {role}
                </Tag>
              ) : null}
              {signs.map((step) => (
                <Tag key={step.stepNo} color="purple" style={{ margin: 0 }}>
                  {t("detail.signing.step", { step: step.stepNo })}
                </Tag>
              ))}
            </Space>
          </div>
        );
      })}
    </>
  );
}

function MilestoneHistory({ milestones }: { milestones: Milestone[] }) {
  const { t } = useTranslation("execution");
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
        options={milestones.map((row) => ({
          value: row.id,
          label: `${row.sequence}. ${row.name}`,
        }))}
        style={{ width: "100%", maxWidth: 340, marginTop: 16 }}
      />
      {history.isPending ? (
        <PageState kind="loading" />
      ) : history.isError ? (
        <PageState kind="error" onRetry={() => void history.refetch()} />
      ) : (
        <HistoryPanel entries={history.data ?? []} />
      )}
    </>
  );
}
function ExecutionEventsTable({ milestones }: { milestones: Milestone[] }) {
  const { t } = useTranslation("milestones");
  const { t: td } = useTranslation("domain");
  const events = useQuery({
    queryKey: ["execution-events", milestones.map((row) => row.id)],
    queryFn: ({ signal }) => getContractEvidence(milestones, signal),
  });
  const types = [...new Set(events.data?.map((row) => row.eventType))];
  return (
    <Panel className={styles.tabPanel}>
      <div className={styles.panelBody}>
        {events.isPending ? (
          <PageState kind="loading" />
        ) : events.isError ? (
          <PageState kind="error" onRetry={() => void events.refetch()} />
        ) : (
          <Table<EvidenceRecord & { milestoneId: string; sequence: number }>
            size="small"
            rowKey="id"
            dataSource={[...(events.data ?? [])].reverse()}
            pagination={{ pageSize: 10, hideOnSinglePage: true }}
            scroll={{ x: "max-content" }}
            columns={[
              {
                key: "at",
                title: t("detail.events.at"),
                render: (_, row) => formatDateTime(row.submittedAt),
                sorter: (a, b) => a.submittedAt.localeCompare(b.submittedAt),
              },
              {
                key: "actor",
                title: t("detail.events.actor"),
                render: () => t("restore.unavailableShort"),
              },
              {
                key: "type",
                title: t("detail.events.type"),
                filters: types.map((type) => ({
                  text: td(`eventType.${type}`),
                  value: type,
                })),
                onFilter: (value, row) => row.eventType === value,
                render: (_, row) => (
                  <Space size={4} wrap>
                    <Typography.Text strong>
                      {td(`eventType.${row.eventType}`)}
                    </Typography.Text>
                    <Tag>
                      {t(`execution:evidenceStatus.${row.verificationStatus}`, {
                        defaultValue: row.verificationStatus,
                      })}
                    </Tag>
                  </Space>
                ),
              },
              {
                key: "milestone",
                title: t("detail.events.milestone"),
                render: (_, row) => td("milestoneNo", { no: row.sequence }),
              },
              {
                key: "note",
                title: t("detail.events.note"),
                render: () => "—",
              },
              {
                key: "document",
                title: t("detail.events.document"),
                render: (_, row) => <EvidenceDocumentLink record={row} />,
              },
            ]}
            expandable={{
              expandedRowRender: (row) => <EvidenceViewer records={[row]} />,
            }}
          />
        )}
      </div>
    </Panel>
  );
}
export default withPermission(ContractDetailPage, "contracts:read");

function MilestoneDecisionStatus({ milestone }: { milestone: Milestone }) {
  const latest = useLatestDecision(milestone.id);
  const { t } = useTranslation("execution");
  return (
    <>
      <Tag>{t(`status.${milestone.status}`)}</Tag>
      {latest.data ? (
        <Tag>{t(`domain:decision.${latest.data.decision}`)}</Tag>
      ) : null}
      <DecisionReadState
        error={latest.error}
        empty={latest.isSuccess && latest.data === null}
        retry={latest.permitted ? () => void latest.refetch() : undefined}
      />
    </>
  );
}

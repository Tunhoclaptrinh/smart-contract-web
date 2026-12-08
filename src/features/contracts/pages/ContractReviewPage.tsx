import "../registerLocales";
import { useState, type ReactNode } from "react";
import { demoContractTitle } from "../lib/demo-contract-title";
import { useTranslation } from "react-i18next";
import { milestoneLabel } from "../lib/milestones";
import { MilestoneBuilder } from "../components/MilestoneBuilder";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  App,
  Button,
  Segmented,
  Space,
  Steps,
  Tabs,
  Tag,
  Timeline,
} from "antd";
import {
  AuditOutlined,
  EditOutlined,
  HighlightOutlined,
  HistoryOutlined,
  OrderedListOutlined,
  RightOutlined,
  ScheduleOutlined,
} from "@ant-design/icons";
import { PageContainer } from "@scw/ui";
import { usePermission, withPermission } from "@/shared/auth/Can";
import { useCurrentUser } from "@/shared/auth/session";
import { AppPage } from "@/shared/layout/AppPage";
import { formatDate, formatDateTime } from "@/shared/lib/format";
import { initialsOf } from "@/shared/lib/initials";
import { ActionBar, type BarAction } from "@/shared/ui/ActionBar";
import { OriginTag } from "@/shared/ui/DomainTags";
import { Money } from "@/shared/ui/Money";
import { PageState } from "@/shared/ui/PageState";
import { useContractTypes, useEvidenceTypes } from "../hooks/useCatalog";
import { Panel } from "@/shared/ui/Panel";
import { TechnicalDetails } from "@/shared/ui/TechnicalInfo";
import { ToneTag } from "@/shared/ui/ToneTag";
import { GuideButton } from "@/features/milestones/components/GuideButton";
import { getContract, transitionContract } from "../api";
import { AgreementStrip } from "../components/AgreementStrip";
import { TermWarnings } from "../components/TermWarnings";
import { CommentDock } from "../components/CommentDock";
import { ContractDocuments } from "../components/ContractDocuments";
import { MilestoneRules } from "../components/MilestoneRules";
import { ContractDocumentLayout } from "../components/ContractDocumentLayout";
import { ContractPreview } from "../components/ContractPreview";
import { ReviewActions } from "../components/ReviewActions";
import { useOrganizationNames } from "../hooks/useOrganizationNames";
import { formatDay } from "../lib/dates";
import { problemOf } from "../lib/draftForm";
import { useErrorText } from "../lib/errorText";
import { historyOf, lifecycleOf, type StageState } from "../lib/lifecycle";
import { toMemberRows } from "../lib/members";
import { canComment, hadReview, reviewActions } from "../lib/review";
import { STATE_TONE, isEditableDraft, partyOf } from "../lib/states";
import type { Contract, Milestone, Party, ReviewAction } from "../types";
import styles from "./ContractReviewPage.module.css";

type Problem = ReturnType<typeof problemOf>;
/** A step refused because the contract moved on: the screen reloads it. */
const STALE = new Set([
  "VERSION_CONFLICT",
  "CONFIRMATION_RESET",
  "INVALID_TRANSITION",
]);

/** CodeCash's contract tabs, in its order; amendments and liquidation once the contract is signed. */
const TABS = [
  "documents",
  "milestones",
  "smart",
  "events",
  "history",
  "signing",
  "amendments",
  "liquidation",
  "participants",
] as const;
type TabKey = (typeof TABS)[number];
const isTab = (value: string | null): value is TabKey =>
  !!value && (TABS as readonly string[]).includes(value);

/** States in which the contract runs and execution (TV4) has its own page for it. */
const RUNNING = new Set(["ACTIVE"]);

/** The names a page shows for the parties and people of one contract. */
interface Names {
  buyer: string;
  supplier: string;
  /** "You · Nguyễn Văn An" for the signed-in user, the user id for anyone else. */
  who: (userId: string) => string;
  organizationOf: (party: Party) => string;
}

/**
 * One contract (`contracts:read`, members only, BR-A01), laid out as CodeCash's contract detail:
 * the code and name with the state in the header, its actions beside them, and the tabs of the old
 * page. Before it runs the contract is drafted, reviewed (both parties confirm the version shown,
 * BR-A08) and signed here; the milestones tab puts the document beside the payment overview, the
 * terms and the milestone timeline. The parts execution fills once the contract runs (payment
 * figures, documents and events, the smart contract, amendments, liquidation) keep their place and
 * say so, with a link to execution's page when the contract is active.
 */
function ContractReviewPage() {
  // Names of the types the administrator added, registered before the page draws them.
  useContractTypes();
  const { t } = useTranslation("contracts");
  const { message } = App.useApp();
  const errorText = useErrorText();
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const [search, setSearch] = useSearchParams();
  const user = useCurrentUser();
  const canDraft = usePermission("contracts:draft-write");
  const canDigitize = usePermission("contracts:digitize");
  const canSignSlots = usePermission("contracts:signature-slots");
  const canVerifySigning = usePermission("signing:verify");
  const canSeeActivity = usePermission("audit-entries:read");
  const queryClient = useQueryClient();
  const nameOf = useOrganizationNames();
  const [problem, setProblem] = useState<Problem>();
  const requested = search.get("tab");
  const tab: TabKey = isTab(requested) ? requested : "milestones";
  const setTab = (key: TabKey) =>
    setSearch(
      (current) => {
        const next = new URLSearchParams(current);
        if (key === "milestones") next.delete("tab");
        else next.set("tab", key);
        return next;
      },
      { replace: true },
    );
  const key = ["contract", id];
  const contract = useQuery({ queryKey: key, queryFn: () => getContract(id) });

  const step = useMutation({
    mutationFn: ({
      action,
      version,
      reason,
    }: {
      action: ReviewAction;
      version: number;
      reason?: string;
    }) => transitionContract(id, version, action, reason),
    onMutate: () => setProblem(undefined),
    onSuccess: (saved: Contract, { action }) => {
      queryClient.setQueryData(key, saved);
      void queryClient.invalidateQueries({ queryKey: ["contracts"] });
      void message.success(t(`review.done.${action}`));
      // As CodeCash, a draft sent to signing goes on to its signature positions.
      if (action === "SEND_TO_SIGN" && canSignSlots)
        void navigate(
          `/contracts/${encodeURIComponent(saved.id)}/sign-positions`,
        );
      if (action === "REOPEN" && canDraft)
        void navigate(`/contracts/new?draft=${encodeURIComponent(saved.id)}`);
    },
    onError: (error) => {
      const found = problemOf(error);
      setProblem(found);
      if (STALE.has(found.code))
        void queryClient.invalidateQueries({ queryKey: key });
    },
  });

  const data = contract.data;
  const party = data ? partyOf(user.organizationId, data) : null;
  const actions = data ? reviewActions(data, party, canDraft) : [];
  const editable =
    !!data && party === "BUYER" && canDraft && isEditableDraft(data.state);
  const codes = [...new Set((problem?.issues ?? []).map((item) => item.code))];
  // The names stored with the contract first; the lookup for older contracts without them.
  const names: Names | null = data
    ? {
        buyer: data.buyerName ?? nameOf(data.organizationId),
        supplier: data.supplierName ?? nameOf(data.supplierId),
        who: (userId) =>
          userId === user.id
            ? t("draft.members.you", { name: user.displayName })
            : userId,
        organizationOf: (side) =>
          side === "BUYER"
            ? (data.buyerName ?? nameOf(data.organizationId))
            : (data.supplierName ?? nameOf(data.supplierId)),
      }
    : null;
  const path = data ? `/contracts/${encodeURIComponent(data.id)}` : "";

  // The guide and the page's tools; the steps of the review (send, confirm) stay buttons beside.
  const tools: BarAction[] = data
    ? [
        ...((data.state === "AGREED" || data.state === "SIGNING") &&
        canVerifySigning
          ? [
              {
                key: "signing",
                label: t("contractList.actions.signNow"),
                icon: <HighlightOutlined />,
                pinned: true,
                button: { type: "primary" } as const,
                onClick: () => navigate(`${path}/signing`),
                testId: "review-signing",
              },
            ]
          : []),
        ...(RUNNING.has(data.state)
          ? [
              {
                key: "execution",
                label: t("detail.actions.execution"),
                icon: <ScheduleOutlined />,
                pinned: true,
                onClick: () =>
                  navigate(
                    `/execution/contracts/${encodeURIComponent(data.id)}`,
                  ),
                testId: "review-execution",
              },
            ]
          : []),
        ...(editable
          ? [
              {
                key: "edit",
                label: t("review.actions.edit"),
                icon: <EditOutlined />,
                onClick: () =>
                  navigate(
                    `/contracts/new?draft=${encodeURIComponent(data.id)}&step=0`,
                  ),
                testId: "review-edit",
              },
            ]
          : []),
        ...(party === "BUYER" && canDigitize
          ? [
              {
                key: "digitize",
                label: t("digitize.open"),
                icon: <OrderedListOutlined />,
                onClick: () => navigate(`${path}/digitize`),
                testId: "review-digitize",
              },
            ]
          : []),
        ...(party === "BUYER" && canSignSlots && data.state === "AGREED"
          ? [
              {
                key: "positions",
                label: t("review.actions.signPositions"),
                icon: <HighlightOutlined />,
                onClick: () => navigate(`${path}/sign-positions`),
                testId: "review-sign-positions",
              },
            ]
          : []),
        ...(data.state === "ACTIVE" && canVerifySigning
          ? [
              {
                key: "verify",
                label: t("contractList.actions.verify"),
                icon: <AuditOutlined />,
                onClick: () =>
                  navigate(`/verify/${encodeURIComponent(data.id)}`),
                testId: "review-verify",
              },
            ]
          : []),
        ...(canSeeActivity
          ? [
              {
                key: "activity",
                label: t("detail.actions.activity"),
                icon: <HistoryOutlined />,
                onClick: () =>
                  navigate(
                    `/activity-log?contract=${encodeURIComponent(data.id)}`,
                  ),
                testId: "review-activity",
              },
            ]
          : []),
      ]
    : [];

  return (
    <AppPage
      active="contracts"
      breadcrumb={[
        { label: t("breadcrumb.contracts"), to: "/contracts" },
        {
          label: data
            ? `${data.code} · ${demoContractTitle(data.title, data.id)}`
            : t("breadcrumb.review"),
        },
      ]}
      tags={
        data ? (
          <>
            <ToneTag tone={STATE_TONE[data.state]}>
              {t(`status.${data.state}`)}
            </ToneTag>
            <OriginTag origin="APP" />
          </>
        ) : null
      }
      extra={
        data ? (
          <Space wrap size={8}>
            <ReviewActions
              actions={actions}
              version={data.version}
              busy={step.isPending ? step.variables?.action : undefined}
              onAct={(action, version, reason) =>
                step.mutateAsync({ action, version, reason })
              }
            />
            <GuideButton topic="contracts" />
            {/* As on CodeCash, the guide sits beside the bar, so two tools already fold. */}
            <ActionBar testId="review-actions" foldFrom={2} actions={tools} />
          </Space>
        ) : null
      }
      contentClassName={styles.page}
    >
      <PageContainer>
        {/* A failed reload keeps the page shown; only a first load that failed replaces it. */}
        {contract.isError && !contract.data ? (
          // BR-A01: a contract the caller may not see is not found, never "forbidden".
          problemOf(contract.error).code === "RECORD_NOT_FOUND" ? (
            <PageState kind="empty" title={t("review.notFound")} />
          ) : (
            <PageState kind="error" onRetry={() => void contract.refetch()} />
          )
        ) : !data || !names ? (
          <PageState kind="loading" />
        ) : (
          <>
            {/* What needs attention before the tabs, where CodeCash put its contract notices. */}
            <div className={styles.notices}>
              {problem ? (
                <Alert
                  type="error"
                  showIcon
                  data-testid="review-error"
                  title={
                    codes.length && step.variables?.action === "SEND_TO_SIGN"
                      ? t("review.notReady")
                      : problem.code === "VERSION_CONFLICT"
                        ? t("review.conflict")
                        : errorText(problem.code)
                  }
                  description={
                    codes.length ? (
                      <ul style={{ margin: 0, paddingInlineStart: 18 }}>
                        {codes.map((code) => (
                          <li key={code}>{errorText(code)}</li>
                        ))}
                      </ul>
                    ) : undefined
                  }
                />
              ) : null}
              {data.state !== "ACTIVE" && data.state !== "CANCELLED" ? (
                <TermWarnings
                  contract={data}
                  onChanged={(saved) => queryClient.setQueryData(key, saved)}
                />
              ) : null}
              {data.state === "CHANGES_REQUESTED" && data.changeRequest ? (
                <Alert
                  type="warning"
                  showIcon
                  data-testid="change-request"
                  title={t("review.changeRequest", {
                    date: formatDate(data.changeRequest.requestedAt),
                    reason: data.changeRequest.reason,
                  })}
                />
              ) : null}
              {data.state === "CANCELLED" ? (
                <Alert
                  type="error"
                  showIcon
                  title={
                    data.cancelReason
                      ? t("review.cancelledBecause", {
                          reason: data.cancelReason,
                        })
                      : t("review.cancelled")
                  }
                />
              ) : hadReview(data) ? (
                // Only a contract still in the old review round has confirmations to show; a
                // draft now goes straight to signing (as CodeCash, which had no such strip).
                <AgreementStrip contract={data} />
              ) : null}
            </div>

            <Tabs
              className={styles.tabs}
              activeKey={tab}
              onChange={(next) => setTab(next as TabKey)}
              items={TABS.filter(
                // CodeCash shows amendments and liquidation once the contract is signed.
                (item) =>
                  (item !== "amendments" && item !== "liquidation") ||
                  RUNNING.has(data.state),
              ).map((item) => ({
                key: item,
                label: t(`detail.tabs.${item}`, {
                  count:
                    item === "milestones"
                      ? data.milestones.length
                      : item === "events" || item === "amendments"
                        ? 0
                        : undefined,
                }),
              }))}
            />
            {tab === "documents" ? (
              <ContractDocuments
                contract={data}
                fallback={<ContractDocument contract={data} names={names} />}
                editable={editable}
              />
            ) : null}
            {tab === "milestones" ? (
              <ContractDocumentLayout
                document={<ContractDocument contract={data} names={names} />}
              >
                <div className={styles.grid}>
                  <div className={styles.sidebar} data-testid="review-summary">
                    <PaymentOverview contract={data} />
                    <TermsPanel contract={data} names={names} />
                  </div>
                  {data.milestones.length ? (
                    <div>
                      {/* The reviewer sees how the milestones differ from the template. */}
                      <MilestoneBuilder value={data.milestones} disabled>
                        <MilestoneBuilder.Deviation
                          removed={data.removedMilestones}
                        />
                      </MilestoneBuilder>
                      <MilestoneTimeline contract={data} names={names} />
                    </div>
                  ) : (
                    <Panel className={styles.tabPanel}>
                      <p className={styles.empty}>{t("detail.noMilestones")}</p>
                    </Panel>
                  )}
                </div>
              </ContractDocumentLayout>
            ) : null}
            {tab === "smart" ? (
              <RunningOnly contract={data} text={t("detail.pending.smart")} />
            ) : null}
            {tab === "events" ? (
              <RunningOnly contract={data} text={t("detail.pending.events")} />
            ) : null}
            {tab === "history" ? (
              <HistoryPanel contract={data} names={names} />
            ) : null}
            {tab === "signing" ? (
              <SigningPanel
                contract={data}
                names={names}
                onSign={
                  (data.state === "AGREED" || data.state === "SIGNING") &&
                  canVerifySigning
                    ? () => navigate(`${path}/signing`)
                    : undefined
                }
              />
            ) : null}
            {tab === "amendments" ? (
              <RunningOnly
                contract={data}
                text={t("detail.pending.amendments")}
              />
            ) : null}
            {tab === "liquidation" ? (
              <RunningOnly
                contract={data}
                text={t("detail.pending.liquidation")}
              />
            ) : null}
            {tab === "participants" ? (
              <Panel className={styles.tabPanel}>
                <div className={styles.panelBody}>
                  <ParticipantRows contract={data} names={names} />
                </div>
              </Panel>
            ) : null}
            {/* BTL: the parties' thread of a contract still in the old review round. CodeCash had
                none, and a draft now goes straight to signing without one. */}
            {hadReview(data) ? (
              <CommentDock
                key={data.id}
                contractId={data.id}
                initiallyOpen={requested === "comments"}
                party={party}
                open={canComment(data.state)}
                userId={user.id}
                between={{ buyer: names.buyer, supplier: names.supplier }}
                onLocked={() =>
                  void queryClient.invalidateQueries({ queryKey: key })
                }
              />
            ) : null}
          </>
        )}
      </PageContainer>
    </AppPage>
  );
}

export default withPermission(ContractReviewPage, "contracts:read");

/** The contract as a document: the text its terms make, filled in as they stand. */
function ContractDocument({
  contract,
  names,
}: {
  contract: Contract;
  names: Names;
}) {
  return (
    <ContractPreview
      terms={{
        code: contract.code,
        title: contract.title,
        type: contract.type,
        buyer: names.buyer,
        supplier: names.supplier,
        valueVnd: contract.valueVnd,
        startDate: contract.startDate,
        endDate: contract.endDate,
        graceDays: contract.graceDays,
        penaltyRatePct: contract.penaltyRatePct,
        maxPenaltyPct: contract.maxPenaltyPct,
        paymentTermDays: contract.paymentTermDays,
        latePaymentRatePct: contract.latePaymentRatePct,
      }}
    />
  );
}

/**
 * The money of the contract (CodeCash's payment overview): the value, and how much is eligible,
 * held and paid. Those three come from execution once the contract runs; until then they read "—"
 * with a line saying so, and the bar stays empty. Never computed in the browser.
 */
function PaymentOverview({ contract }: { contract: Contract }) {
  const { t } = useTranslation("contracts");
  const rows: [string, ReactNode, string?][] = [
    [
      t("detail.payment.contractValue"),
      <Money key="value" value={contract.valueVnd} context="full" />,
    ],
    [t("detail.payment.eligible"), "—", styles.paymentSettled],
    [t("detail.payment.held"), "—"],
    [t("detail.payment.transferred"), "—"],
  ];
  return (
    <Panel className={`${styles.sideCard} ${styles.payment}`}>
      <h2>{t("detail.payment.title")}</h2>
      {rows.map(([label, value, className]) => (
        <div key={label} className={styles.paymentRow}>
          <span className={styles.paymentLabel}>{label}</span>
          <b className={`${styles.paymentValue} ${className ?? ""}`}>{value}</b>
        </div>
      ))}
      <div
        className={styles.bar}
        role="img"
        aria-label={t("detail.payment.progressAria")}
      >
        <span className={styles.barSettled} style={{ width: "0%" }} />
      </div>
      <div className={styles.unit}>
        {RUNNING.has(contract.state)
          ? t("detail.payment.onExecution")
          : t("detail.payment.notRunning")}
      </div>
    </Panel>
  );
}

/** A term reads as a sentence, so the label sits above its value instead of squeezing beside it. */
function TermRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className={styles.termRow}>
      <span className={styles.paymentLabel}>{label}</span>
      <b className={styles.termValue}>{value}</b>
    </div>
  );
}

/** The terms a reader checks first, with the workflow and rule set folded as technical details. */
function TermsPanel({ contract, names }: { contract: Contract; names: Names }) {
  const { t } = useTranslation("contracts");
  const { t: td } = useTranslation("domain");
  return (
    <Panel className={`${styles.sideCard} ${styles.people}`}>
      <h2>{t("detail.terms.title")}</h2>
      <TermRow label={t("detail.terms.buyer")} value={names.buyer} />
      <TermRow label={t("detail.terms.supplier")} value={names.supplier} />
      <TermRow
        label={t("detail.terms.policy")}
        value={td(`policy.${contract.approvalPolicy}`)}
      />
      <TermRow
        label={t("detail.terms.period")}
        value={`${formatDay(contract.startDate)} – ${formatDay(contract.endDate)}`}
      />
      <TermRow
        label={t("detail.terms.penalty")}
        value={t("review.terms.penaltyValue", {
          grace: contract.graceDays,
          rate: contract.penaltyRatePct,
          cap: contract.maxPenaltyPct,
        })}
      />
      <TermRow
        label={t("detail.terms.payment")}
        value={
          contract.paymentTermDays === null
            ? t("review.terms.noPayment")
            : t("review.terms.paymentValue", {
                days: contract.paymentTermDays,
                rate: contract.latePaymentRatePct,
              })
        }
      />
      <TechnicalDetails
        items={[
          {
            key: "template",
            label: t("detail.terms.template"),
            value: contract.templateSnapshot?.name,
          },
          {
            key: "workflow",
            label: t("detail.terms.workflow"),
            value: td(`workflow.${contract.workflowTemplate}`, {
              defaultValue: contract.workflowTemplate,
            }),
          },
          {
            key: "ruleSet",
            label: t("review.terms.ruleSet"),
            value: contract.ruleSetId ? (
              <span data-testid="review-rule-set">
                {td(`ruleSet.${contract.ruleSetId}`, {
                  defaultValue: contract.ruleSetId,
                })}
                {contract.ruleSetVersion ? ` · ${contract.ruleSetVersion}` : ""}
              </span>
            ) : undefined,
          },
        ]}
      />
    </Panel>
  );
}

type MilestoneFilter = "all" | "open" | "done";
/** The first milestone starts open, the rest folded to one line each, as on CodeCash. */
const OPEN_AT_START = 1;

/**
 * The milestones as CodeCash's timeline: a filter (all, to handle, eligible), open or fold all,
 * and a card per milestone on a rail. Before the contract runs none is eligible yet; each card
 * says who carries it out and who approves it (the members' duties), its documents and terms.
 */
function MilestoneTimeline({
  contract,
  names,
}: {
  contract: Contract;
  names: Names;
}) {
  const { t } = useTranslation("contracts");
  const milestones = contract.milestones;
  const [filter, setFilter] = useState<MilestoneFilter>("all");
  const [open, setOpen] = useState<Set<number>>(
    () => new Set(milestones.slice(0, OPEN_AT_START).map((m) => m.sequence)),
  );
  // Eligibility is execution's; nothing is eligible before the contract runs.
  const finished = 0;
  const shown = filter === "done" ? [] : milestones;
  const allOpen = shown.every((m) => open.has(m.sequence));
  const rows = toMemberRows(contract.members);
  const toggle = (sequence: number) =>
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(sequence)) next.delete(sequence);
      else next.add(sequence);
      return next;
    });
  return (
    <div className={styles.timelineWrap}>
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
              label: t("detail.timeline.done", { count: finished }),
            },
          ]}
          data-testid="milestone-filter"
        />
        <Button
          type="link"
          size="small"
          onClick={() =>
            setOpen(
              allOpen ? new Set() : new Set(milestones.map((m) => m.sequence)),
            )
          }
          data-testid="milestone-toggle-all"
        >
          {allOpen
            ? t("detail.timeline.collapseAll")
            : t("detail.timeline.expandAll")}
        </Button>
      </div>
      {shown.length ? (
        <ol className={styles.timeline} data-testid="milestone-timeline">
          {shown.map((m, index) => (
            <MilestoneItem
              key={m.sequence}
              milestone={m}
              contract={contract}
              running={RUNNING.has(contract.state)}
              executors={rows
                .filter((row) => row.executes.includes(m.sequence))
                .map((row) => names.who(row.userId))}
              approvers={rows
                .filter((row) => row.approves.includes(m.sequence))
                .map((row) => names.who(row.userId))}
              isLast={index === shown.length - 1}
              open={open.has(m.sequence)}
              onToggle={() => toggle(m.sequence)}
            />
          ))}
        </ol>
      ) : (
        <p className={styles.empty}>{t(`detail.timeline.none.${filter}`)}</p>
      )}
    </div>
  );
}

function MilestoneItem({
  milestone: m,
  contract,
  running,
  executors,
  approvers,
  isLast,
  open,
  onToggle,
}: {
  milestone: Milestone;
  contract: Contract;
  running: boolean;
  executors: string[];
  approvers: string[];
  isLast: boolean;
  open: boolean;
  onToggle: () => void;
}) {
  const { t } = useTranslation("contracts");
  const { t: td } = useTranslation("domain");
  // Registers the catalogue's document names (`domain:eventType.<code>`).
  useEvidenceTypes();
  const due = m.dueDate
    ? t("detail.milestone.due", { date: formatDay(m.dueDate) })
    : t("detail.milestone.noDue");
  // The share of the value sits with the terms, so the head keeps CodeCash's name, state, amount.
  const terms = [
    t("detail.milestone.share", { percent: m.paymentPercent }),
    t(`detail.milestone.approval.${m.approval ?? "CONTRACT"}`),
    m.latePenalty
      ? t("detail.milestone.penaltyOn")
      : t("detail.milestone.penaltyOff"),
  ].join(" · ");
  return (
    <li className={styles.milestone} data-testid="milestone-item">
      <div className={styles.rail}>
        {isLast ? null : <span className={styles.railLine} />}
        <span className={`${styles.marker} ${styles.markerActive}`}>
          {m.sequence}
        </span>
      </div>
      <Panel
        as="div"
        className={`${styles.milestoneCard} ${styles.cardActive}`}
      >
        <div
          className={styles.cardHead}
          role="button"
          tabIndex={0}
          aria-expanded={open}
          onClick={onToggle}
          onKeyDown={(event) => {
            if (event.target !== event.currentTarget) return;
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              onToggle();
            }
          }}
          data-testid="milestone-head"
        >
          <div className={styles.nameRow}>
            <RightOutlined
              className={styles.chevron}
              data-open={open || undefined}
              aria-hidden
            />
            <b className={styles.name}>
              {td("milestoneNo", { no: m.sequence })} · {milestoneLabel(m, td)}
            </b>
            <Tag
              color={running ? "processing" : "default"}
              style={{ margin: 0 }}
            >
              {running
                ? t("detail.milestone.running")
                : t("detail.milestone.notStarted")}
            </Tag>
            {m.source === "EDITED" ? (
              <Tag color="processing" bordered={false} style={{ margin: 0 }}>
                {t("draft.milestones.edited")}
              </Tag>
            ) : null}
            {m.source === "ADDED" ? (
              <Tag color="warning" bordered={false} style={{ margin: 0 }}>
                {t("draft.milestones.added")}
              </Tag>
            ) : null}
          </div>
          <div className={styles.amountBlock}>
            <Money
              value={m.plannedVnd}
              context="full"
              className={styles.amount}
            />
          </div>
          {open ? null : (
            <div className={styles.foldedLine}>
              <span className={styles.due}>
                {due} · {terms}
              </span>
            </div>
          )}
        </div>
        {open ? (
          <div className={styles.cardBody}>
            <div className={styles.info}>
              <div className={styles.meta}>
                <span className={styles.due}>{due}</span>
                {(m.eventTypes ?? []).map((event) => (
                  <Tag key={event} color="blue" bordered={false}>
                    {td(`eventType.${event}`, { defaultValue: event })}
                  </Tag>
                ))}
              </div>
              {m.evidenceNote ? (
                <div
                  className={styles.fact}
                  data-testid="milestone-evidence-note"
                >
                  <span className={styles.factLabel}>
                    {t("draft.milestones.evidenceNote")}{" "}
                  </span>
                  <b>{m.evidenceNote}</b>
                </div>
              ) : null}
              <div className={styles.fact}>
                <span className={styles.factLabel}>
                  {t("detail.milestone.terms")}{" "}
                </span>
                <b>{terms}</b>
              </div>
              <div className={styles.fact}>
                <span className={styles.factLabel}>
                  {t("detail.milestone.executors")}{" "}
                </span>
                <b>{executors.join(", ") || t("detail.milestone.nobody")}</b>
              </div>
              <div className={styles.fact}>
                <span className={styles.factLabel}>
                  {t("detail.milestone.approvers")}{" "}
                </span>
                <b>{approvers.join(", ") || t("detail.milestone.nobody")}</b>
              </div>
            </div>
            <MilestoneRules contract={contract} milestone={m} />
          </div>
        ) : null}
      </Panel>
    </li>
  );
}

/**
 * A part of CodeCash's contract that runs on execution's data (TV4): kept in its place, it says
 * what will be there and, once the contract is active, links to execution's page for it.
 */
function RunningOnly({ contract, text }: { contract: Contract; text: string }) {
  const { t } = useTranslation("contracts");
  const navigate = useNavigate();
  return (
    <Panel className={styles.tabPanel}>
      <div className={styles.panelBody} data-testid="running-only">
        <p className={styles.empty}>{text}</p>
        {RUNNING.has(contract.state) ? (
          <div>
            <Button
              icon={<ScheduleOutlined />}
              onClick={() =>
                navigate(
                  `/execution/contracts/${encodeURIComponent(contract.id)}`,
                )
              }
            >
              {t("detail.actions.execution")}
            </Button>
          </div>
        ) : null}
      </div>
    </Panel>
  );
}

const stepStatus: Record<StageState, "finish" | "process" | "wait"> = {
  DONE: "finish",
  CURRENT: "process",
  PENDING: "wait",
};

/** CodeCash's state history: the lifecycle as steps, then what happened, newest first. */
function HistoryPanel({
  contract,
  names,
}: {
  contract: Contract;
  names: Names;
}) {
  const { t } = useTranslation("contracts");
  const { t: td } = useTranslation("domain");
  const { t: tc } = useTranslation("common");
  const cancelled = contract.state === "CANCELLED";
  return (
    <Space orientation="vertical" size={16} style={{ width: "100%" }}>
      <Panel className={styles.tabPanel}>
        <Steps
          size="small"
          responsive
          data-testid="lifecycle"
          items={lifecycleOf(contract).map((row) => ({
            title: t(`detail.lifecycle.${row.stage}`),
            status:
              cancelled && row.state === "CURRENT"
                ? "error"
                : stepStatus[row.state],
            content:
              cancelled && row.state === "CURRENT"
                ? t("detail.lifecycle.cancelled")
                : row.at
                  ? formatDate(row.at)
                  : undefined,
          }))}
        />
      </Panel>
      <Panel className={styles.tabPanel}>
        <div className={styles.panelBody}>
          <h2>{t("detail.history.title")}</h2>
          <Timeline
            data-testid="history"
            items={historyOf(contract).map((entry) => ({
              key: `${entry.kind}-${entry.at}`,
              content: (
                <>
                  <b>
                    {entry.kind === "CONFIRMED"
                      ? t("detail.history.CONFIRMED", {
                          party: td(`side.${entry.party}`),
                          version: entry.version,
                        })
                      : entry.kind === "CHANGES_REQUESTED"
                        ? t("detail.history.CHANGES_REQUESTED", {
                            reason: entry.reason,
                          })
                        : "role" in entry
                          ? t(`detail.history.${entry.kind}`, {
                              role: tc(`roles.${entry.role}.name`),
                            })
                          : t(`detail.history.${entry.kind}`)}
                  </b>
                  {"note" in entry && entry.note ? (
                    <div data-testid="history-note">
                      {t("detail.history.deviationNote", { note: entry.note })}
                    </div>
                  ) : null}
                  <div className={styles.duty}>
                    {[
                      formatDateTime(entry.at),
                      "name" in entry && entry.name
                        ? entry.name
                        : "userId" in entry
                          ? names.who(entry.userId)
                          : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                </>
              ),
            }))}
          />
        </div>
      </Panel>
    </Space>
  );
}

/**
 * Who signs and in which order (CodeCash's signing tab): one row per turn, with the role the
 * template gives it and its party. Signing itself, and each turn's progress, is the signing
 * service's (TV3); here a turn is ahead, waiting, or signed once the contract is active.
 */
function SigningPanel({
  contract,
  names,
  onSign,
}: {
  contract: Contract;
  names: Names;
  onSign?: () => void;
}) {
  const { t } = useTranslation("contracts");
  const { t: tc } = useTranslation("common");
  const { t: td } = useTranslation("domain");
  const roles = contract.templateSnapshot?.signerRoles?.split(";") ?? [];
  const state =
    contract.state === "ACTIVE"
      ? "SIGNED"
      : contract.state === "AGREED" || contract.state === "SIGNING"
        ? "PENDING"
        : "AHEAD";
  return (
    <Panel className={styles.tabPanel}>
      <div className={styles.panelBody} data-testid="signing-panel">
        {contract.signers.length ? (
          <>
            <Space
              style={{ justifyContent: "space-between", width: "100%" }}
              wrap
            >
              <h2 style={{ margin: 0 }}>
                {t("detail.signing.title", { count: contract.signers.length })}
              </h2>
              {onSign ? (
                <Button
                  type="primary"
                  icon={<HighlightOutlined />}
                  onClick={onSign}
                >
                  {t("contractList.actions.signNow")}
                </Button>
              ) : null}
            </Space>
            <p className={styles.empty}>{t(`detail.signing.hint.${state}`)}</p>
            {contract.signers.map((signer, index) => (
              <div
                key={index}
                className={styles.person}
                data-testid="signing-turn"
              >
                <span className={styles.avatar}>{index + 1}</span>
                <div className={styles.personInfo}>
                  <b>{signer.userId ? names.who(signer.userId) : "—"}</b>
                  <div className={styles.personRole}>
                    {[
                      roles[index]
                        ? tc(`roles.${roles[index]}.name`)
                        : td(`side.${signer.party}`),
                      names.organizationOf(signer.party),
                    ].join(" · ")}
                  </div>
                </div>
                <Tag
                  color={
                    state === "SIGNED"
                      ? "success"
                      : state === "PENDING"
                        ? "processing"
                        : "default"
                  }
                >
                  {t(`detail.signing.state.${state}`)}
                </Tag>
              </div>
            ))}
          </>
        ) : (
          <p className={styles.empty}>{t("detail.signing.none")}</p>
        )}
      </div>
    </Panel>
  );
}

/** One row per member, with the role, the milestones they carry out or approve, and their turns. */
function ParticipantRows({
  contract,
  names,
}: {
  contract: Contract;
  names: Names;
}) {
  const { t } = useTranslation("contracts");
  const { t: tc } = useTranslation("common");
  const { t: td } = useTranslation("domain");
  const rows = toMemberRows(contract.members);
  if (!rows.length)
    return <p className={styles.empty}>{t("detail.participants.none")}</p>;
  return (
    <>
      {rows.map((row) => {
        const turns = contract.signers
          .map((signer, index) => ({ signer, index }))
          .filter(({ signer }) => signer.userId === row.userId);
        const duties = [
          row.executes.length
            ? t("detail.participants.executes", {
                list: row.executes.map((no) => `MS${no}`).join(", "),
              })
            : null,
          row.approves.length
            ? t("detail.participants.approves", {
                list: row.approves.map((no) => `MS${no}`).join(", "),
              })
            : null,
        ].filter(Boolean);
        const who = names.who(row.userId);
        return (
          <div
            key={row.userId}
            className={styles.person}
            data-testid="review-member"
          >
            <span className={styles.avatar}>{initialsOf(who)}</span>
            <div className={styles.personInfo}>
              <b>{who}</b>
              <div className={styles.personRole}>
                {[
                  td(`side.${row.party}`),
                  names.organizationOf(row.party),
                ].join(" · ")}
              </div>
              {duties.length ? (
                <div className={styles.duty}>{duties.join(" · ")}</div>
              ) : null}
            </div>
            <Space size={4} wrap>
              {row.role ? (
                <Tag color="blue" style={{ margin: 0 }}>
                  {tc(`roles.${row.role}.name`, { defaultValue: row.role })}
                </Tag>
              ) : null}
              {turns.map(({ index }) => (
                <Tag key={index} color="purple" style={{ margin: 0 }}>
                  {t("detail.participants.step", { step: index + 1 })}
                </Tag>
              ))}
            </Space>
          </div>
        );
      })}
    </>
  );
}

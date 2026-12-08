import "../registerLocales";
import { useState, type ReactNode } from "react";
import { demoContractTitle } from "../lib/demo-contract-title";
import { useTranslation } from "react-i18next";
import { MilestoneBuilder } from "../components/MilestoneBuilder";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, App, Space, Tabs } from "antd";
import {
  AuditOutlined,
  EditOutlined,
  HighlightOutlined,
  HistoryOutlined,
  OrderedListOutlined,
  ScheduleOutlined,
} from "@ant-design/icons";
import { PageContainer } from "@scw/ui";
import { usePermission, withPermission } from "@/shared/auth/Can";
import { useCurrentUser } from "@/shared/auth/session";
import { AppPage } from "@/shared/layout/AppPage";
import { formatDate } from "@/shared/lib/format";
import { ActionBar, type BarAction } from "@/shared/ui/ActionBar";
import { OriginTag } from "@/shared/ui/DomainTags";
import { Money } from "@/shared/ui/Money";
import { PageState } from "@/shared/ui/PageState";
import { useContractTypes } from "../hooks/useCatalog";
import { Panel } from "@/shared/ui/Panel";
import { TechnicalDetails } from "@/shared/ui/TechnicalInfo";
import { ToneTag } from "@/shared/ui/ToneTag";
import { GuideButton } from "@/features/milestones/components/GuideButton";
import { getContract, transitionContract } from "../api";
import { TermWarnings } from "../components/TermWarnings";
import { CommentDock } from "../components/CommentDock";
import { ContractDocuments } from "../components/ContractDocuments";
import { ContractDocumentLayout } from "../components/ContractDocumentLayout";
import { ContractPreview } from "../components/ContractPreview";
import { ReviewActions } from "../components/ReviewActions";
import { useOrganizationNames } from "../hooks/useOrganizationNames";
import { isOneOf, useUrlChoice } from "../hooks/useUrlChoice";
import { formatDay } from "../lib/dates";
import { problemOf } from "../lib/draftForm";
import { useErrorText } from "../lib/errorText";
import { canComment, hadReview, reviewActions } from "../lib/review";
import { STATE_TONE, isEditableDraft, partyOf } from "../lib/states";
import type { Contract, ReviewAction } from "../types";
import styles from "./ContractReviewPage.module.css";
import { MilestoneTimeline } from "../components/review/ContractMilestones";
import {
  HistoryPanel,
  ParticipantRows,
  RunningOnly,
  SigningPanel,
} from "../components/review/ContractPanels";
import { RUNNING, type Names } from "../components/review/types";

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
  const user = useCurrentUser();
  const canDraft = usePermission("contracts:draft-write");
  const canDigitize = usePermission("contracts:digitize");
  const canSignSlots = usePermission("contracts:signature-slots");
  const canVerifySigning = usePermission("signing:verify");
  const canSeeActivity = usePermission("audit-entries:read");
  const queryClient = useQueryClient();
  const nameOf = useOrganizationNames();
  const [problem, setProblem] = useState<Problem>();
  // The open tab lives in the URL (`?tab=signing`): a shared link or a reload shows the same one.
  const [tab, setTab] = useUrlChoice<TabKey>("tab", TABS, "milestones");
  // `?tab=comments` (a notification's link) opens the parties' thread, which is not a tab.
  const [search] = useSearchParams();
  const requested = search.get("tab");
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
              ) : null}
            </div>

            <Tabs
              className={styles.tabs}
              activeKey={tab}
              onChange={(next) => {
                if (isOneOf(TABS, next)) setTab(next);
              }}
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

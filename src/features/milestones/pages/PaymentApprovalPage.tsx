import "../i18n";
import { DemoFillButton } from "@/shared/ui/DemoFillButton";
import { useId, useRef, useState } from "react";
import {
  Alert,
  App as AntApp,
  Button,
  Descriptions,
  Input,
  Modal,
  Pagination,
  Select,
  Space,
} from "antd";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link, useParams, useSearchParams } from "react-router-dom";
import type { ApprovalSlot, ApprovalRole } from "@scw/contracts";
import { Can, usePermission } from "@/shared/auth/Can";
import { Forbidden } from "@/shared/auth/Forbidden";
import { useCurrentUser } from "@/shared/auth/session";
import { AppPage } from "@/shared/layout/AppPage";
import { statusRepeatsDecision, statusTone } from "@/shared/lib/domain";
import { formatDateTime } from "@/shared/lib/format";
import { DecisionTag, MilestoneStatusTag } from "@/shared/ui/DomainTags";
import { Money } from "@/shared/ui/Money";
import { PageState } from "@/shared/ui/PageState";
import { KeyFigures, SideCard, SideSection } from "@/shared/ui/SidePanel";
import { TrackingCode } from "@/shared/ui/TechnicalInfo";
import { ToneTag } from "@/shared/ui/ToneTag";
import {
  approveMilestone,
  getApprovalPreview,
  listEvidence,
  refreshWorkflow,
  rejectMilestone,
  requestApprovalInfo,
  type PendingItem,
} from "../api";
import { useMilestoneRef } from "../hooks/useMilestoneRef";
import { ContractSideLayout } from "../components/ContractSideLayout";
import { JourneyUnavailable } from "../components/JourneyUnavailable";
import { MilestoneJourney } from "../components/MilestoneJourney";
import { PaymentOrderPanel } from "../components/PaymentOrderPanel";
import { BankTransferPanel } from "../components/BankTransferPanel";
import {
  EvidenceViewerButton,
  type EvidenceEvent,
} from "../components/EvidenceDrawer";
import { PdfTile } from "../components/PdfTile";
import { EvidenceViewer } from "../components/EvidenceViewer";
import { GuideButton } from "../components/GuideButton";
import {
  createPaymentOrder,
  errorCodeOf,
  getPaymentOrder,
  isUpstreamUnavailable,
  listPaymentOrders,
  newIdempotencyKey,
  type PaymentOrder,
  type PaymentOrderStatus,
} from "../paymentOrders";
import styles from "./PaymentApprovalPage.module.css";

/** Translated text of a failed payment call: the business code, never the raw code. */
function useErrorText() {
  const { t } = useTranslation("milestones");
  return (error: unknown) => {
    const code = errorCodeOf(error);
    return t(`payment.errors.${code}`, {
      defaultValue: t("payment.errors.UNKNOWN"),
    });
  };
}

/** Milestone approvals and the separately authorized payment-order workspace. */
export default function PaymentApprovalPage() {
  const { t } = useTranslation(["milestones", "execution", "approvals"]);
  const { t: td } = useTranslation("domain");
  const params = useParams();
  const [search] = useSearchParams();
  const orderId = search.get("order");
  const canTransfer = usePermission("payments:transfer");
  const canReadApprovals = usePermission("approvals:read");
  const contractId = params.contractId;
  const sequence = params.milestoneNo ? Number(params.milestoneNo) : undefined;
  const valid =
    !!contractId &&
    sequence !== undefined &&
    Number.isInteger(sequence) &&
    sequence > 0;
  const milestoneView = valid && !orderId;
  const title = milestoneView ? t("execution:tasks") : t("approvals:nav");
  // The same read the workspace makes (one cache entry): the title names the milestone as the old screen did.
  const named = useMilestoneRef(
    contractId ?? "",
    sequence ?? 0,
    milestoneView && (canReadApprovals || canTransfer),
  );
  if (milestoneView ? !canReadApprovals && !canTransfer : !canTransfer)
    return <Forbidden />;
  return (
    <AppPage
      active={milestoneView ? "executionTasks" : "approvals"}
      breadcrumb={[
        {
          label: title,
          to: milestoneView ? "/tasks" : orderId ? "/approvals" : undefined,
        },
        ...(orderId
          ? [{ label: t("payment.order.title") }]
          : valid
            ? [
                {
                  label: t("approve.title", {
                    no: sequence,
                    name: named.milestone
                      ? td(
                          `milestoneType.${named.milestone.type ?? named.milestone.name}`,
                          { defaultValue: named.milestone.name },
                        )
                      : contractId,
                  }),
                },
              ]
            : []),
      ]}
      extra={milestoneView ? <GuideButton topic="tasks" /> : undefined}
      contentClassName={styles.content}
    >
      {orderId ? (
        <PaymentOrderDetail orderId={orderId} />
      ) : valid ? (
        <ApprovalWorkspace contractId={contractId} sequence={sequence} />
      ) : params.contractId ? (
        <PageState kind="notFound" />
      ) : (
        <PaymentOrderList />
      )}
    </AppPage>
  );
}

function LoadError({
  error,
  onRetry,
}: {
  error: unknown;
  onRetry: () => void;
}) {
  const { t } = useTranslation("milestones");
  const { t: tc } = useTranslation("common");
  const text = useErrorText();
  return (
    <Alert
      type={isUpstreamUnavailable(error) ? "warning" : "error"}
      showIcon
      data-testid="payment-load-error"
      title={
        isUpstreamUnavailable(error)
          ? t("payment.notConnected.title")
          : text(error)
      }
      description={
        isUpstreamUnavailable(error)
          ? t("payment.notConnected.body")
          : undefined
      }
      action={
        <Button size="small" onClick={onRetry}>
          {tc("common.retry")}
        </Button>
      }
    />
  );
}

/** The organization's payment orders; each opens on the screen of its milestone. */
function PaymentOrderList() {
  const { t } = useTranslation("milestones");
  const { t: td } = useTranslation("domain");
  const [milestoneFilter, setMilestoneFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    PaymentOrderStatus | undefined
  >(undefined);
  const [page, setPage] = useState(1);
  const limit = 10;

  const orders = useQuery({
    queryKey: [
      "payment-orders",
      "list",
      milestoneFilter.trim(),
      statusFilter ?? "ALL",
      page,
      limit,
    ],
    queryFn: ({ signal }) =>
      listPaymentOrders(
        {
          ...(milestoneFilter.trim()
            ? { milestoneId: milestoneFilter.trim() }
            : {}),
          ...(statusFilter ? { status: statusFilter } : {}),
          page,
          limit,
        },
        signal,
      ),
    placeholderData: (prev) => prev,
  });
  if (orders.isPending) return <PageState kind="loading" />;
  if (orders.isError)
    return (
      <LoadError error={orders.error} onRetry={() => void orders.refetch()} />
    );
  const items = orders.data.items;
  return (
    <SideCard>
      <SideSection
        title={t("payment.list.title")}
        extra={
          <span>
            {t("payment.list.totalCount", { total: orders.data.total })}
          </span>
        }
      >
        <Alert
          type="info"
          showIcon
          title={t("payment.list.hint")}
          style={{ marginBottom: 12 }}
        />
        <Space wrap size={8} style={{ marginBottom: 12, width: "100%" }}>
          <Input.Search
            allowClear
            value={milestoneFilter}
            placeholder={t("payment.list.searchPlaceholder")}
            onChange={(event) => {
              setMilestoneFilter(event.target.value);
              setPage(1);
            }}
            style={{ width: 260, maxWidth: "100%" }}
            data-testid="payment-list-search"
          />
          <Select<PaymentOrderStatus | "ALL">
            value={statusFilter ?? "ALL"}
            onChange={(value) => {
              setStatusFilter(value === "ALL" ? undefined : value);
              setPage(1);
            }}
            style={{ width: 180 }}
            data-testid="payment-list-status"
            options={[
              { value: "ALL", label: t("payment.list.allStatuses") },
              { value: "APPROVED", label: t("payment.order.status.APPROVED") },
              { value: "SENT", label: t("payment.order.status.SENT") },
              { value: "PENDING", label: t("payment.order.status.PENDING") },
              { value: "FAILED", label: t("payment.order.status.FAILED") },
            ]}
          />
          {milestoneFilter || statusFilter ? (
            <Button
              size="small"
              onClick={() => {
                setMilestoneFilter("");
                setStatusFilter(undefined);
                setPage(1);
              }}
              data-testid="payment-list-clear"
            >
              {t("payment.list.clearFilters")}
            </Button>
          ) : null}
        </Space>
        {items.length ? (
          <>
            <ul className={styles.documents} data-testid="payment-order-list">
              {items.map((order) => {
                return (
                  <li key={order.id} className={styles.document}>
                    <PdfTile variant="plain" />
                    <div className={styles.documentInfo}>
                      <b>{order.milestoneId}</b>
                      <span className={styles.documentMeta}>
                        <Money value={order.amountVnd} context="full" /> ·{" "}
                        {order.contractId} ·{" "}
                        {td(`decision.${order.decision.decision}`)} ·{" "}
                        {formatDateTime(order.createdAt)}
                      </span>
                    </div>
                    <ToneTag
                      tone={order.status === "FAILED" ? "danger" : "primary"}
                    >
                      {t(`payment.order.status.${order.status}`, {
                        defaultValue: order.status,
                      })}
                    </ToneTag>
                    <Link
                      to={`/approvals?order=${encodeURIComponent(order.id)}`}
                    >
                      {t("payment.list.open")}
                    </Link>
                  </li>
                );
              })}
            </ul>
            {orders.data.total > limit ? (
              <div style={{ marginTop: 12 }}>
                <Pagination
                  current={orders.data.page}
                  pageSize={orders.data.limit}
                  total={orders.data.total}
                  onChange={(nextPage) => setPage(nextPage)}
                  showSizeChanger={false}
                />
              </div>
            ) : null}
          </>
        ) : (
          <PageState kind="empty" title={t("payment.list.empty")} />
        )}
      </SideSection>
    </SideCard>
  );
}

/** One payment order, read by its own id (`GET /payment-orders/{id}`), not looked up in the list. */
function PaymentOrderDetail({ orderId }: { orderId: string }) {
  const { t } = useTranslation("milestones");
  const { t: td } = useTranslation("domain");
  const order = useQuery({
    queryKey: ["payment-orders", "one", orderId],
    queryFn: ({ signal }) => getPaymentOrder(orderId, signal),
    retry: false,
  });
  if (order.isPending) return <PageState kind="loading" />;
  if (order.isError)
    return (
      <LoadError error={order.error} onRetry={() => void order.refetch()} />
    );
  const data = order.data;
  return (
    <ContractSideLayout
      contractId={data.contractId}
      context={<>{data.milestoneId}</>}
    >
      <SideCard>
        <SideSection
          title={
            <span className={styles.titleRow}>
              {t("payment.order.title")}
              <DecisionTag decision={data.decision.decision} />
            </span>
          }
          extra={<Link to="/approvals">{t("payment.list.title")}</Link>}
        >
          <KeyFigures
            items={[
              {
                key: "payable",
                label: t("approve.proposal.payable"),
                value: <Money value={data.amountVnd} context="full" />,
                tone: "success",
              },
              {
                key: "penalty",
                label: t("approve.proposal.penalty"),
                value: "—",
                description: t("payment.figures.noPenalty"),
              },
            ]}
          />
          <p className={styles.explain}>
            {t("payment.explain.order", {
              decision: td(`decision.${data.decision.decision}`),
            })}{" "}
            <b>
              <Money value={data.amountVnd} context="full" />
            </b>
          </p>
        </SideSection>
        <SideSection>
          <Descriptions
            size="small"
            column={1}
            style={{ marginBottom: 12 }}
            items={[
              {
                key: "orderId",
                label: t("payment.order.idLabel"),
                children: <TrackingCode code={data.id} />,
              },
              {
                key: "contractId",
                label: t("payment.order.contractLabel"),
                children: data.contractId,
              },
              {
                key: "milestoneId",
                label: t("payment.order.milestoneLabel"),
                children: data.milestoneId,
              },
              {
                key: "evaluationId",
                label: t("payment.order.evaluationLabel"),
                children: <TrackingCode code={data.decision.evaluationId} />,
              },
            ]}
          />
          <PaymentOrderPanel order={data} hideBankActions trackTransfer />
        </SideSection>
        <BankTransferPanel order={data} />
      </SideCard>
    </ContractSideLayout>
  );
}

function ApprovalWorkspace({
  contractId,
  sequence,
}: {
  contractId: string;
  sequence: number;
}) {
  const { t } = useTranslation("milestones");
  const { t: td } = useTranslation("domain");
  const { t: tc } = useTranslation("common");
  const { t: te } = useTranslation("execution");
  const { message } = AntApp.useApp();
  const canTransfer = usePermission("payments:transfer");
  const canVote = usePermission("approvals:vote");
  const canReadApprovals = usePermission("approvals:read");
  const actor = useCurrentUser();
  const queryClient = useQueryClient();
  const errorText = useErrorText();
  const noteId = useId();
  const [note, setNote] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [createError, setCreateError] = useState<unknown>(null);
  // One key per intent: a repeated click (or retry after a failure) cannot create a second order.
  const key = useRef<{ milestone: string; value: string } | null>(null);
  const sending = useRef(false);
  const {
    execution,
    contract: info,
    milestone: detail,
    milestoneId,
    settled,
  } = useMilestoneRef(contractId, sequence);
  const recorded = useQuery({
    queryKey: ["milestone-evidence", milestoneId],
    queryFn: ({ signal }) => listEvidence(milestoneId!, signal),
    enabled: !!milestoneId,
    refetchInterval: ({ state }) =>
      state.data?.some(
        ({ verificationStatus }) => verificationStatus === "VERIFYING",
      )
        ? 1800
        : false,
  });
  const hasVote =
    detail?.status === "WAITING_APPROVAL" &&
    detail.pending.some(
      ({ kind, state, subject }) =>
        kind === "APPROVAL" && state === "BLOCKING" && subject === actor.role,
    );
  const preview = useQuery({
    queryKey: [
      "approval-preview",
      actor.id,
      milestoneId,
      detail?.status,
      detail?.evaluation?.evaluationId,
    ],
    queryFn: ({ signal }) => getApprovalPreview(milestoneId!, signal),
    enabled:
      canReadApprovals &&
      !!milestoneId &&
      !!info?.binding &&
      (!!hasVote || !detail?.evaluation),
    retry: false,
  });
  const orders = useQuery({
    queryKey: ["payment-orders", "milestone", actor.id, milestoneId],
    queryFn: ({ signal }) =>
      listPaymentOrders({ milestoneId, limit: 1 }, signal),
    enabled: canTransfer && settled && !!milestoneId,
  });
  const mayRespond =
    canVote &&
    !!detail &&
    !!info?.buyer.id &&
    actor.organizationId === info.buyer.id &&
    !["PAYMENT_REQUESTED", "COMPLETED", "REJECTED"].includes(detail.status) &&
    info.lifecycle !== "CLOSED";
  const vote = useMutation({
    mutationFn: (choice: "approve" | "reject" | "requestInfo") => {
      const id = detail!.id;
      if (choice === "approve")
        return approveMilestone(id, note.trim() || undefined);
      if (choice === "reject") return rejectMilestone(id, note.trim());
      return requestApprovalInfo(id, note.trim());
    },
    onSuccess: async (_, choice) => {
      setNote("");
      message.success(
        te(
          choice === "approve"
            ? "actionApproved"
            : choice === "reject"
              ? "actionRejected"
              : "approvalInfoRequested",
        ),
      );
      await refreshWorkflow(queryClient);
    },
  });

  const create = useMutation({
    mutationFn: () => {
      if (!canTransfer || !milestoneId)
        return Promise.reject(new Error("MILESTONE_ID_UNVERIFIED"));
      // A key belongs to one milestone: the same body with the same key is a safe repeat.
      if (key.current?.milestone !== milestoneId)
        key.current = { milestone: milestoneId, value: newIdempotencyKey() };
      return createPaymentOrder(milestoneId, key.current.value);
    },
    onSuccess: async () => {
      key.current = null;
      setConfirming(false);
      setCreateError(null);
      message.success(t("payment.create.done", { id: milestoneId ?? "" }));
      await queryClient.invalidateQueries({ queryKey: ["payment-orders"] });
    },
    onError: (error) => {
      setConfirming(false);
      setCreateError(error);
    },
  });

  if (!settled || (canTransfer && milestoneId && orders.isPending))
    return <PageState kind="loading" />;
  if (canTransfer && orders.isError)
    return (
      <LoadError error={orders.error} onRetry={() => void orders.refetch()} />
    );

  const order: PaymentOrder | undefined = canTransfer
    ? orders.data?.items[0]
    : undefined;
  const decision = preview.data ?? detail?.evaluation;
  const previewingVote = hasVote && preview.data && !preview.data.persisted;
  const decisionType = order?.decision.decision ?? decision?.decision;
  const canCreate = !!milestoneId;
  const buyerName = info?.buyer.name;
  // Only evidence still missing belongs in this block; approvals have their own block below.
  const missing: PendingItem[] = (detail?.pending ?? []).filter(
    (item) =>
      ["EVIDENCE", "UNAUTHORIZED"].includes(item.kind) && item.state !== "DONE",
  );
  const slots: ApprovalSlot[] = (detail?.pending ?? []).flatMap((item) =>
    item.kind === "APPROVAL" && item.subject
      ? [
          {
            role: item.subject as ApprovalRole,
            required: true,
            partyId: info?.buyer.id ?? "",
            personName: "",
            state:
              item.state === "DONE"
                ? ("APPROVED" as const)
                : ("PENDING" as const),
            at: null,
            eventId: null,
            isYou:
              mayRespond &&
              item.subject === actor.role &&
              item.state === "BLOCKING",
          },
        ]
      : [],
  );
  const mayApprove =
    detail?.status === "WAITING_APPROVAL" && slots.some((slot) => slot.isYou);
  const heading = info ? `${info.code} · ${info.title}` : contractId;

  return (
    <ContractSideLayout
      contractId={contractId}
      context={
        <>
          {heading}
          {info ? ` · ${info.supplier.name}` : ""}
        </>
      }
      nav={
        detail ? (
          <MilestoneJourney
            milestone={detail}
            current="approval"
            contract={info}
            order={order}
            // The approval stage belongs to this screen, not to the execution one.
            links={{
              approval: `/approvals/${encodeURIComponent(contractId)}/${sequence}`,
            }}
          />
        ) : (
          <JourneyUnavailable current="approval" />
        )
      }
    >
      {execution.isError || !detail || !milestoneId ? (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 12 }}
          title={
            milestoneId
              ? t("payment.milestoneInfo.unavailable", { id: milestoneId })
              : t("payment.milestoneInfo.unknownId")
          }
        />
      ) : null}
      <SideCard>
        <SideSection
          title={
            <span className={styles.titleRow}>
              {t(
                previewingVote
                  ? "payment.preview.title"
                  : order || decision?.persisted
                    ? "approve.proposal.currentTitle"
                    : "approve.proposal.title",
              )}
              {decisionType ? <DecisionTag decision={decisionType} /> : null}
              {detail &&
              detail.status in statusTone &&
              !(
                decisionType &&
                statusRepeatsDecision(
                  detail.status as keyof typeof statusTone,
                  decisionType,
                )
              ) ? (
                <MilestoneStatusTag
                  status={detail.status as keyof typeof statusTone}
                />
              ) : null}
            </span>
          }
          extra={
            <Link
              to={`/contracts/${encodeURIComponent(contractId)}/milestones/${sequence}/decision`}
            >
              {t("approve.proposal.trace")}
            </Link>
          }
        >
          <KeyFigures
            items={[
              {
                key: "planned",
                label: t("approve.proposal.milestoneValue"),
                value: detail ? (
                  <Money value={detail.plannedVnd} context="full" />
                ) : (
                  "—"
                ),
                description: detail ? undefined : t("payment.figures.noData"),
              },
              {
                key: "penalty",
                label: t("approve.proposal.penalty"),
                value: (
                  <Money value={decision?.amounts.penaltyVnd} context="full" />
                ),
              },
              {
                key: "payable",
                label: t("approve.proposal.payable"),
                value: order ? (
                  <Money value={order.amountVnd} context="full" />
                ) : (
                  <Money value={decision?.amounts.payableVnd} context="full" />
                ),
                tone:
                  order ||
                  (decision && BigInt(decision.amounts.payableVnd) > 0n)
                    ? "success"
                    : undefined,
              },
            ]}
          />
          <p className={styles.explain}>
            {order ? (
              <>
                {t("payment.explain.order", {
                  decision: td(`decision.${order.decision.decision}`),
                })}{" "}
                <b>
                  <Money value={order.amountVnd} context="full" />
                </b>
              </>
            ) : previewingVote ? (
              t("payment.preview.hypothetical")
            ) : decision ? (
              td(`reason.${decision.reasonCode}`, {
                defaultValue: t("payment.preview.result", {
                  decision: td(`decision.${decision.decision}`),
                }),
              })
            ) : preview.isFetching ? (
              t("payment.preview.loading")
            ) : (
              t("payment.preview.unavailable")
            )}
          </p>
        </SideSection>

        {order ? (
          <SideSection title={t("payment.order.title")}>
            <PaymentOrderPanel
              order={order}
              buyerName={buyerName}
              trackTransfer
            />
          </SideSection>
        ) : null}

        <SideSection title={t("approve.documents.title")}>
          {recorded.data ? (
            <EvidenceViewer records={recorded.data} />
          ) : (
            <Alert
              type="info"
              showIcon
              title={t("payment.documents.unavailable")}
              style={{ marginBottom: 8 }}
            />
          )}
          <ul className={styles.documents}>
            {missing.map((item) => (
              <li key={item.key} className={styles.document}>
                <PdfTile variant="plain" />
                <div className={styles.documentInfo}>
                  <b>
                    {item.subject
                      ? td(`eventType.${item.subject}`, {
                          defaultValue: item.subject,
                        })
                      : item.kind}
                  </b>
                  <span className={styles.documentMeta}>
                    {t("approve.documents.missing", {
                      side: td(`side.${item.side}`, {
                        defaultValue: item.side,
                      }),
                    })}
                  </span>
                </div>
                <ToneTag tone="danger">
                  {t(`payment.documents.state.${item.state}`, {
                    defaultValue: item.state,
                  })}
                </ToneTag>
              </li>
            ))}
          </ul>
        </SideSection>

        <SideSection title={t("payment.progress.title")}>
          {!slots.length && (
            <Alert
              type="info"
              showIcon
              title={t("payment.progress.unavailable")}
              style={{ marginBottom: slots.length ? 8 : 0 }}
            />
          )}
          <ol className={styles.steps}>
            {slots.map((slot, index) => (
              <StepItem key={slot.role} slot={slot} index={index} />
            ))}
          </ol>
        </SideSection>

        <SideSection>
          {!mayRespond && (
            <Alert
              type="warning"
              showIcon
              data-testid="vote-locked"
              title={t("payment.vote.locked")}
              style={{ marginBottom: 12 }}
            />
          )}
          {vote.isError && (
            <Alert
              type="error"
              showIcon
              title={te(`errors.${errorCodeOf(vote.error)}`, {
                defaultValue: te("actionUnexpectedError"),
              })}
            />
          )}
          <div className={styles.noteBlock}>
            <label htmlFor={noteId} className={styles.noteLabel}>
              {t("approve.note.label")}
              <DemoFillButton
                disabled={!mayRespond || vote.isPending}
                onClick={() => {
                  setNote(
                    t("workLite.approve.demoNote", {
                      milestone: `${td("milestoneNo", { no: sequence })}`,
                    }),
                  );
                }}
              >
                {tc("demoFill.action")}
              </DemoFillButton>
              <span className={styles.noteHint}>{t("approve.note.hint")}</span>
            </label>
            <Input.TextArea
              id={noteId}
              rows={2}
              value={note}
              disabled={!mayRespond || vote.isPending}
              placeholder={t("approve.note.placeholder")}
              maxLength={2000}
              showCount
              onChange={(event) => setNote(event.target.value)}
            />
          </div>
          <div className={styles.actions}>
            <Button
              danger
              disabled={!mayRespond || !note.trim() || vote.isPending}
              onClick={() => vote.mutate("reject")}
              data-testid="vote-reject"
            >
              {t("approve.actions.reject")}
            </Button>
            <Button
              color="orange"
              variant="outlined"
              disabled={!mayRespond || !note.trim() || vote.isPending}
              onClick={() => vote.mutate("requestInfo")}
              data-testid="vote-request-info"
            >
              {t("approve.actions.requestInfo")}
            </Button>
            <Button
              color="green"
              variant="solid"
              disabled={!mayApprove || vote.isPending}
              onClick={() => vote.mutate("approve")}
              data-testid="approve-payment"
            >
              {t("approve.actions.approve")}
            </Button>
          </div>
        </SideSection>

        {canTransfer && (
          <SideSection title={t("payment.create.title")}>
            <p className={styles.explain}>
              {t("payment.create.hint", { id: milestoneId ?? "—" })}
            </p>
            {!canCreate ? (
              <Alert
                type="warning"
                showIcon
                data-testid="create-locked"
                title={t("payment.create.idUnverified.title")}
                description={t("payment.create.idUnverified.body")}
                style={{ margin: "12px 0" }}
              />
            ) : null}
            {createError ? (
              <Alert
                type={isUpstreamUnavailable(createError) ? "warning" : "error"}
                showIcon
                role="alert"
                data-testid="payment-create-error"
                title={errorText(createError)}
                style={{ margin: "12px 0" }}
              />
            ) : null}
            {order ? (
              <Alert type="info" showIcon title={t("payment.create.exists")} />
            ) : (
              <Can permission="payments:transfer">
                {(allowed) => (
                  <div className={styles.actions}>
                    <Button
                      type="primary"
                      disabled={!allowed || !canCreate || create.isPending}
                      loading={create.isPending}
                      onClick={() => setConfirming(true)}
                      data-testid="create-payment-order"
                      title={
                        allowed ? undefined : t("payment.create.noPermission")
                      }
                    >
                      {t("payment.create.action")}
                    </Button>
                  </div>
                )}
              </Can>
            )}
          </SideSection>
        )}
      </SideCard>
      <Modal
        open={confirming}
        title={t("payment.create.confirm.title")}
        okText={t("payment.create.confirm.submit")}
        cancelText={t("payment.create.confirm.cancel")}
        confirmLoading={create.isPending}
        onOk={() => {
          // A second hit before the first answer returns must not send a second request.
          if (sending.current) return;
          sending.current = true;
          create.mutate(undefined, {
            onSettled: () => {
              sending.current = false;
            },
          });
        }}
        onCancel={() => setConfirming(false)}
      >
        {t("payment.create.confirm.body", { id: milestoneId ?? "" })}
      </Modal>
    </ContractSideLayout>
  );
}

function StepItem({ slot, index }: { slot: ApprovalSlot; index: number }) {
  const { t } = useTranslation("milestones");
  const { t: td } = useTranslation("domain");
  const tone =
    slot.state === "APPROVED"
      ? "Done"
      : slot.state === "REJECTED"
        ? "Stopped"
        : slot.isYou
          ? "Current"
          : "Pending";
  const marker =
    slot.state === "APPROVED"
      ? "✓"
      : slot.state === "REJECTED"
        ? "×"
        : String(index + 1);
  return (
    <li className={`${styles.step} ${styles[`step${tone}`]}`}>
      <span
        className={`${styles.marker} ${styles[`marker${tone}`]}`}
        aria-hidden="true"
      >
        {marker}
      </span>
      <div className={styles.stepBody}>
        <b>{td(`approvalRole.${slot.role}`)}</b>
        {slot.isYou || slot.personName ? (
          <> · {slot.isYou ? t("approve.progress.you") : slot.personName}</>
        ) : null}
        <div className={styles.stepSub}>
          {slot.state === "PENDING"
            ? t(
                slot.isYou
                  ? "approve.progress.state.CURRENT_YOU"
                  : "approve.progress.state.WAITING",
              )
            : t(`approve.progress.state.${slot.state}`, {
                time: slot.at ? formatDateTime(slot.at) : "",
              })}
        </div>
      </div>
    </li>
  );
}

/** The evidence of the milestone, one row per event with the button that opens its document. */
export function EvidenceRows({
  events,
  plannedVnd,
}: {
  events: EvidenceEvent[];
  plannedVnd: string;
}) {
  const { t } = useTranslation("milestones");
  const { t: td } = useTranslation("domain");
  return (
    <>
      {events.map((event) => (
        <li key={event.id} className={styles.document}>
          <PdfTile variant="plain" />
          <div className={styles.documentInfo}>
            <b>{td(`eventType.${event.type}`, { defaultValue: event.type })}</b>
            <span className={styles.documentMeta}>
              {event.invoice
                ? t("invoice.summary", {
                    reference: `${event.invoice.symbol} · ${event.invoice.number}`,
                  })
                : t("approve.documents.recorded", {
                    by: event.recordedBy ?? event.actor ?? "",
                    at: formatDateTime(event.at),
                  })}
              {event.invoice ? (
                <>
                  {" "}
                  · <Money value={event.invoice.amountVnd} context="full" />
                </>
              ) : null}
            </span>
          </div>
          <EvidenceViewerButton event={event} plannedVnd={plannedVnd} />
        </li>
      ))}
    </>
  );
}

import "../locales";
import { DemoFillButton } from "@/shared/ui/DemoFillButton";
import { useId, useRef, useState } from "react";
import { Alert, App as AntApp, Button, Input, Modal } from "antd";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link, useParams, useSearchParams } from "react-router-dom";
import type { ApprovalSlot } from "@scw/contracts";
import { Can, withPermission } from "@/shared/auth/Can";
import { AppPage } from "@/shared/layout/AppPage";
import { statusRepeatsDecision, statusTone } from "@/shared/lib/domain";
import { formatDateTime } from "@/shared/lib/format";
import { DecisionTag, MilestoneStatusTag } from "@/shared/ui/DomainTags";
import { Money } from "@/shared/ui/Money";
import { PageState } from "@/shared/ui/PageState";
import { KeyFigures, SideCard, SideSection } from "@/shared/ui/SidePanel";
import { ToneTag } from "@/shared/ui/ToneTag";
import type { PendingItem } from "../api";
import { useMilestoneRef } from "../hooks/useMilestoneRef";
import { ContractSideLayout } from "../components/ContractSideLayout";
import { JourneyUnavailable } from "../components/JourneyUnavailable";
import { MilestoneJourney } from "../components/MilestoneJourney";
import { PaymentInstructionPanel } from "../components/PaymentInstructionPanel";
import {
  EvidenceViewerButton,
  type EvidenceEvent,
} from "../components/EvidenceDrawer";
import { PdfTile } from "../components/PdfTile";
import {
  createPaymentOrder,
  errorCodeOf,
  getPaymentOrder,
  isUpstreamUnavailable,
  listPaymentOrders,
  MILESTONE_ID_VERIFIED,
  newIdempotencyKey,
  type PaymentOrder,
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

/**
 * Payment approval of a milestone. The approval vote (approve, reject, request info) has no
 * backend yet, so it is drawn and locked; creating the payment order is its own action on
 * `POST /payment-orders`. Without a milestone in the route, the organization's payment orders.
 */
function PaymentApprovalPage() {
  const { t } = useTranslation("milestones");
  const params = useParams();
  const [search] = useSearchParams();
  const orderId = search.get("order");
  const contractId = params.contractId;
  const sequence = params.milestoneNo ? Number(params.milestoneNo) : undefined;
  const valid =
    !!contractId &&
    sequence !== undefined &&
    Number.isInteger(sequence) &&
    sequence > 0;
  const title = t("nav.approvals");
  // The same read the workspace makes (one cache entry): the title names the milestone as the old screen did.
  const named = useMilestoneRef(contractId ?? "", sequence ?? 0, valid);
  return (
    <AppPage
      active="approvals"
      breadcrumb={[
        { label: title, to: valid || orderId ? "/approvals" : undefined },
        ...(orderId
          ? [{ label: t("payment.order.title") }]
          : valid
            ? [
                {
                  label: t("approve.title", {
                    no: sequence,
                    name: named.milestone?.name ?? contractId,
                  }),
                },
              ]
            : []),
      ]}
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

export default withPermission(PaymentApprovalPage, "payments:transfer");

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
  const orders = useQuery({
    queryKey: ["payment-orders", "list"],
    queryFn: ({ signal }) => listPaymentOrders({}, signal),
  });
  if (orders.isPending) return <PageState kind="loading" />;
  if (orders.isError)
    return (
      <LoadError error={orders.error} onRetry={() => void orders.refetch()} />
    );
  const items = orders.data.items;
  return (
    <SideCard>
      <SideSection title={t("payment.list.title")}>
        <Alert
          type="info"
          showIcon
          title={t("payment.list.hint")}
          style={{ marginBottom: 12 }}
        />
        {items.length ? (
          <ul className={styles.documents} data-testid="payment-order-list">
            {items.map((order) => {
              return (
                <li key={order.id} className={styles.document}>
                  <PdfTile variant="plain" />
                  <div className={styles.documentInfo}>
                    <b>{order.milestoneId}</b>
                    <span className={styles.documentMeta}>
                      <Money value={order.amountVnd} context="full" /> ·{" "}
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
                  <Link to={`/approvals?order=${encodeURIComponent(order.id)}`}>
                    {t("payment.list.open")}
                  </Link>
                </li>
              );
            })}
          </ul>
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
          <PaymentInstructionPanel order={data} />
        </SideSection>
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
  const { message } = AntApp.useApp();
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
  const orders = useQuery({
    queryKey: ["payment-orders", "milestone", milestoneId],
    queryFn: ({ signal }) =>
      listPaymentOrders({ milestoneId, limit: 1 }, signal),
    enabled: settled && !!milestoneId,
  });

  const create = useMutation({
    mutationFn: () => {
      if (!milestoneId || !MILESTONE_ID_VERIFIED)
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

  if (!settled || (milestoneId && orders.isPending))
    return <PageState kind="loading" />;
  if (orders.isError)
    return (
      <LoadError error={orders.error} onRetry={() => void orders.refetch()} />
    );

  const order: PaymentOrder | undefined = orders.data?.items[0];
  const canCreate = MILESTONE_ID_VERIFIED && !!milestoneId;
  const buyerName = info?.buyer.name;
  // Only evidence still missing belongs in this block; approvals have their own block below.
  const missing: PendingItem[] = (detail?.pending ?? []).filter(
    (item) =>
      ["EVIDENCE", "UNAUTHORIZED"].includes(item.kind) && item.state !== "DONE",
  );
  // Execution has no evidence list and payment no approval slots yet: both stay empty, never invented.
  const evidence: EvidenceEvent[] = [];
  const slots: ApprovalSlot[] = [];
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
                order
                  ? "approve.proposal.currentTitle"
                  : "approve.proposal.title",
              )}
              {order ? (
                <DecisionTag decision={order.decision.decision} />
              ) : null}
              {detail &&
              detail.status in statusTone &&
              !(
                order &&
                statusRepeatsDecision(
                  detail.status as keyof typeof statusTone,
                  order.decision.decision,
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
                value: "—",
                description: t("payment.figures.noPenalty"),
              },
              {
                key: "payable",
                label: t("approve.proposal.payable"),
                value: order ? (
                  <Money value={order.amountVnd} context="full" />
                ) : (
                  "—"
                ),
                description: order ? undefined : t("payment.figures.noPayable"),
                tone: order ? "success" : undefined,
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
            ) : (
              t("payment.explain.none")
            )}
          </p>
        </SideSection>

        {order ? (
          <SideSection title={t("payment.order.title")}>
            <PaymentInstructionPanel order={order} buyerName={buyerName} />
          </SideSection>
        ) : null}

        <SideSection title={t("approve.documents.title")}>
          <Alert
            type="info"
            showIcon
            title={t("payment.documents.unavailable")}
            style={{ marginBottom: 8 }}
          />
          <ul className={styles.documents}>
            <EvidenceRows
              events={evidence}
              plannedVnd={detail?.plannedVnd ?? "0"}
            />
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
          <Alert
            type="info"
            showIcon
            title={t("payment.progress.unavailable")}
            style={{ marginBottom: slots.length ? 8 : 0 }}
          />
          <ol className={styles.steps}>
            {slots.map((slot, index) => (
              <StepItem key={slot.role} slot={slot} index={index} />
            ))}
          </ol>
        </SideSection>

        <SideSection>
          <Alert
            type="warning"
            showIcon
            data-testid="vote-locked"
            title={t("payment.vote.locked")}
            style={{ marginBottom: 12 }}
          />
          <div className={styles.noteBlock}>
            <label htmlFor={noteId} className={styles.noteLabel}>
              {t("approve.note.label")}
              <DemoFillButton
                disabled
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
              disabled
              placeholder={t("approve.note.placeholder")}
              maxLength={2000}
              showCount
              onChange={(event) => setNote(event.target.value)}
            />
          </div>
          <div className={styles.actions}>
            <Button danger disabled data-testid="vote-reject">
              {t("approve.actions.reject")}
            </Button>
            <Button
              color="orange"
              variant="outlined"
              disabled
              data-testid="vote-request-info"
            >
              {t("approve.actions.requestInfo")}
            </Button>
            <Button
              color="green"
              variant="solid"
              disabled
              data-testid="approve-payment"
            >
              {t("approve.actions.approve")}
            </Button>
          </div>
        </SideSection>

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
        <b>{td(`approvalRole.${slot.role}`)}</b> ·{" "}
        {slot.isYou ? t("approve.progress.you") : slot.personName}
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

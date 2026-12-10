import "../i18n";
import { useRef, useState } from "react";
import {
  Alert,
  App as AntApp,
  Button,
  Descriptions,
  Modal,
  Space,
  Tag,
} from "antd";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Spin } from "antd";
import { QrCollectionPanel } from "./QrCollectionPanel";
import {
  SettlementChannelSwitch,
  type SettlementChannel,
} from "./SettlementChannelSwitch";
import { useTranslation } from "react-i18next";
import { usePermission } from "@/shared/auth/Can";
import { useCurrentUser } from "@/shared/auth/session";
import { formatDateTime } from "@/shared/lib/format";
import { Money } from "@/shared/ui/Money";
import { SideSection } from "@/shared/ui/SidePanel";
import { TechnicalDetails, TrackingCode } from "@/shared/ui/TechnicalInfo";
import { ToneTag } from "@/shared/ui/ToneTag";
import {
  errorCodeOf,
  getBankTransfer,
  getCollectionMode,
  settlementView,
  getBankTransferHistory,
  isTimeoutError,
  isTransferNotFound,
  maskAccountNumber,
  reconcileBankTransfer,
  reconcilePaymentOrder,
  retryBankTransfer,
  sendBankTransfer,
  type BankTransfer,
  type BankTransferStatus,
  type PaymentOrder,
} from "../paymentOrders";

const TRANSFER_TONE: Record<
  BankTransferStatus,
  "warning" | "primary" | "success" | "danger"
> = {
  PENDING: "warning",
  PROCESSING: "primary",
  SETTLED: "success",
  FAILED: "danger",
  COLLECTED: "primary",
};

function PayoutBankTransferPanel({ order }: { order: PaymentOrder }) {
  const { t } = useTranslation("milestones");
  const { message } = AntApp.useApp();
  const actor = useCurrentUser();
  const canTransfer = usePermission("payments:transfer");
  const isFinanceApprover = actor.role === "FINANCE_APPROVER";
  const canDispatch = canTransfer && isFinanceApprover;
  const queryClient = useQueryClient();

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [ambiguousTimeout, setAmbiguousTimeout] = useState(false);
  const [reservationPending, setReservationPending] = useState(false);
  const [actionError, setActionError] = useState<unknown>(null);
  const sendingRef = useRef(false);

  const transferQuery = useQuery({
    queryKey: ["payment-orders", "bank-transfer", order.id],
    queryFn: async ({ signal }) => {
      try {
        return await getBankTransfer(order.id, signal);
      } catch (error) {
        if (isTransferNotFound(error)) return null;
        throw error;
      }
    },
    retry: false,
  });

  const transfer: BankTransfer | null | undefined = transferQuery.data;

  const historyQuery = useQuery({
    queryKey: ["payment-orders", "bank-transfer-history", order.id],
    queryFn: ({ signal }) => getBankTransferHistory(order.id, signal),
    enabled: !!transfer,
    retry: false,
  });

  const refreshTransfer = async () => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: ["payment-orders", "bank-transfer", order.id],
      }),
      queryClient.invalidateQueries({
        queryKey: ["payment-orders", "bank-transfer-history", order.id],
      }),
      queryClient.invalidateQueries({
        queryKey: ["payment-orders", "one", order.id],
      }),
    ]);
  };

  const handleActionError = async (error: unknown) => {
    setActionError(error);
    const code = errorCodeOf(error);
    if (code === "ORDER_NOT_CONFIRMED") {
      setReservationPending(true);
    }
    if (isTimeoutError(error) || code === "NETWORK") {
      setAmbiguousTimeout(true);
    }
    await refreshTransfer();
  };

  const reconcileS4 = useMutation({
    mutationFn: () => reconcilePaymentOrder(order.id),
    onSuccess: async () => {
      setReservationPending(false);
      setActionError(null);
      message.success(t("payment.order.reconcileDone"));
      await refreshTransfer();
    },
    onError: (error) => {
      setActionError(error);
    },
  });

  const dispatch = useMutation({
    mutationFn: () => sendBankTransfer(order.id),
    onSuccess: async () => {
      setConfirmOpen(false);
      setActionError(null);
      setAmbiguousTimeout(false);
      setReservationPending(false);
      await refreshTransfer();
    },
    onError: async (error) => {
      setConfirmOpen(false);
      await handleActionError(error);
    },
  });

  const reconcile = useMutation({
    mutationFn: () => reconcileBankTransfer(order.id),
    onSuccess: async () => {
      setActionError(null);
      setAmbiguousTimeout(false);
      await refreshTransfer();
    },
    onError: async (error) => {
      await handleActionError(error);
    },
  });

  const retry = useMutation({
    mutationFn: () => retryBankTransfer(order.id),
    onSuccess: async () => {
      setActionError(null);
      setAmbiguousTimeout(false);
      await refreshTransfer();
    },
    onError: async (error) => {
      await handleActionError(error);
    },
  });

  const busy =
    dispatch.isPending ||
    reconcile.isPending ||
    retry.isPending ||
    reconcileS4.isPending;

  const isTerminal =
    transfer?.status === "SETTLED" || transfer?.status === "FAILED";
  const provider = transfer?.provider ?? "SIMULATOR";
  const errorText = actionError
    ? t(`payment.errors.${errorCodeOf(actionError)}`, {
        defaultValue: t("payment.errors.UNKNOWN"),
      })
    : null;

  return (
    <SideSection title={t("payment.transfer.title")}>
      <Space orientation="vertical" size={12} style={{ width: "100%" }}>
        <Space wrap size={8} data-testid="payment-state-badges">
          <ToneTag tone={order.status === "FAILED" ? "danger" : "primary"}>
            {t("payment.order.title")}:{" "}
            {t(`payment.order.status.${order.status}`, {
              defaultValue: order.status,
            })}
          </ToneTag>
          <Tag
            color={reservationPending ? "orange" : "green"}
            data-testid="s4-reservation-tag"
          >
            {t("payment.order.reservationLabel")}:{" "}
            {reservationPending
              ? t("payment.order.reservationStates.CONFIRMATION_PENDING")
              : t("payment.order.reservationStates.CONFIRMED")}
          </Tag>
          {transfer ? (
            <span data-testid="bank-transfer-status-tag">
              <ToneTag tone={TRANSFER_TONE[transfer.status]}>
                {t("payment.transfer.statusLabel")}:{" "}
                {t(`payment.transfer.status.${transfer.status}`, {
                  defaultValue: transfer.status,
                })}
              </ToneTag>
            </span>
          ) : null}
          <Tag
            color={provider === "PAYOS" ? "purple" : "default"}
            data-testid="bank-provider-tag"
          >
            {t(`payment.transfer.provider.${provider}`, {
              defaultValue: provider,
            })}
          </Tag>
        </Space>

        <Alert
          type={provider === "PAYOS" ? "warning" : "info"}
          showIcon
          title={
            provider === "PAYOS"
              ? t("payment.transfer.liveNotice")
              : t("payment.transfer.simulatedNotice")
          }
        />

        {reservationPending ? (
          <Alert
            type="warning"
            showIcon
            data-testid="s4-confirmation-pending-alert"
            title={t("payment.errors.ORDER_NOT_CONFIRMED")}
            action={
              canTransfer ? (
                <Button
                  size="small"
                  loading={reconcileS4.isPending}
                  onClick={() => reconcileS4.mutate()}
                  data-testid="reconcile-s4-button"
                >
                  {t("payment.order.reconcileAction")}
                </Button>
              ) : undefined
            }
          />
        ) : null}

        {ambiguousTimeout ? (
          <Alert
            type="warning"
            showIcon
            data-testid="bank-timeout-alert"
            title={t("payment.transfer.timeoutNotice")}
          />
        ) : null}

        {transfer?.manualReconciliationRequired ||
        transfer?.recoveryStatus === "MANUAL_RECONCILIATION_REQUIRED" ? (
          <Alert
            type="warning"
            showIcon
            data-testid="manual-reconciliation-alert"
            title={t(
              "payment.transfer.recovery.MANUAL_RECONCILIATION_REQUIRED",
            )}
            description={t("payment.transfer.recovery.manualNotice")}
          />
        ) : transfer?.recoveryStatus === "RETRYING" ? (
          <Alert
            type="info"
            showIcon
            data-testid="recovery-retrying-alert"
            title={t("payment.transfer.recovery.RETRYING", {
              count: transfer.recoveryAttempts ?? 0,
            })}
          />
        ) : null}

        {errorText ? (
          <Alert
            type="error"
            showIcon
            role="alert"
            data-testid="bank-transfer-error"
            title={errorText}
          />
        ) : null}

        {transferQuery.isError ? (
          <Alert
            type="error"
            showIcon
            data-testid="bank-transfer-load-error"
            title={t(`payment.errors.${errorCodeOf(transferQuery.error)}`, {
              defaultValue: t("payment.errors.UNKNOWN"),
            })}
            action={
              <Button size="small" onClick={() => void transferQuery.refetch()}>
                {t("payment.transfer.refreshAction")}
              </Button>
            }
          />
        ) : transfer ? (
          <Descriptions
            size="small"
            column={1}
            bordered
            data-testid="bank-transfer-details"
            items={[
              {
                key: "status",
                label: t("payment.transfer.statusLabel"),
                children: t(`payment.transfer.status.${transfer.status}`, {
                  defaultValue: transfer.status,
                }),
              },
              {
                key: "amount",
                label: t("payment.transfer.confirm.amountLabel"),
                children: <Money value={transfer.amountVnd} context="full" />,
              },
              {
                key: "provider",
                label: t("payment.transfer.providerLabel"),
                children: t(`payment.transfer.provider.${provider}`, {
                  defaultValue: provider,
                }),
              },
              {
                key: "transferId",
                label: t("payment.transfer.transferIdLabel"),
                children: transfer.transferId ? (
                  <TrackingCode code={transfer.transferId} />
                ) : (
                  "—"
                ),
              },
              {
                key: "reference",
                label: t("payment.transfer.referenceLabel"),
                children: transfer.reference ? (
                  <TrackingCode code={transfer.reference} />
                ) : (
                  "—"
                ),
              },
              {
                key: "attempts",
                label: t("payment.transfer.attemptsLabel"),
                children: String(transfer.attempts),
              },
              ...(transfer.maskedBeneficiaryAccount || transfer.beneficiaryName
                ? [
                    {
                      key: "beneficiary",
                      label: t("payment.transfer.beneficiary.title"),
                      children: [
                        transfer.beneficiaryName,
                        transfer.beneficiaryBankBin,
                        transfer.maskedBeneficiaryAccount
                          ? maskAccountNumber(transfer.maskedBeneficiaryAccount)
                          : null,
                      ]
                        .filter(Boolean)
                        .join(" · "),
                    },
                  ]
                : []),
            ]}
          />
        ) : (
          <Alert
            type="info"
            showIcon
            data-testid="bank-transfer-empty"
            title={t("payment.transfer.notSent")}
          />
        )}

        {!canDispatch ? (
          <Alert
            type="info"
            showIcon
            data-testid="bank-transfer-unauthorized"
            title={t("payment.transfer.onlyFinanceApprover")}
          />
        ) : (
          <Space wrap size={8}>
            {!transfer && !transferQuery.isError ? (
              <Button
                type="primary"
                disabled={busy}
                loading={dispatch.isPending}
                onClick={() => setConfirmOpen(true)}
                data-testid="send-bank-transfer"
              >
                {t("payment.transfer.sendAction")}
              </Button>
            ) : null}
            {transfer && !isTerminal ? (
              <>
                <Button
                  type="primary"
                  disabled={busy}
                  loading={reconcile.isPending}
                  onClick={() => reconcile.mutate()}
                  data-testid="reconcile-bank-transfer"
                >
                  {t("payment.transfer.reconcileAction")}
                </Button>
                <Button
                  disabled={busy}
                  loading={retry.isPending}
                  onClick={() => retry.mutate()}
                  data-testid="retry-bank-transfer"
                >
                  {t("payment.transfer.retryAction")}
                </Button>
              </>
            ) : null}
            {canTransfer && !reservationPending && !transfer ? (
              <Button
                disabled={busy}
                loading={reconcileS4.isPending}
                onClick={() => reconcileS4.mutate()}
                data-testid="reconcile-s4-button"
              >
                {t("payment.order.reconcileAction")}
              </Button>
            ) : null}
          </Space>
        )}

        {transfer ? (
          <TechnicalDetails
            items={[
              {
                key: "history",
                label: t("payment.transfer.history.title"),
                value: (
                  <ul
                    data-testid="bank-transfer-history"
                    style={{ margin: 0, paddingLeft: 16 }}
                  >
                    {(historyQuery.data?.attempts ?? transfer.history)
                      .length ? (
                      (historyQuery.data?.attempts ?? transfer.history).map(
                        (item) => (
                          <li key={`${item.number}-${item.at}`}>
                            {t("payment.transfer.history.attempt", {
                              number: item.number,
                              outcome: item.outcome,
                            })}{" "}
                            · {item.actorId} · {formatDateTime(item.at)}
                          </li>
                        ),
                      )
                    ) : (
                      <li>{t("payment.transfer.history.empty")}</li>
                    )}
                  </ul>
                ),
              },
            ]}
          />
        ) : null}
      </Space>

      <Modal
        open={confirmOpen}
        title={t("payment.transfer.confirm.title")}
        okText={t("payment.transfer.confirm.submit")}
        cancelText={t("payment.transfer.confirm.cancel")}
        confirmLoading={dispatch.isPending}
        onOk={() => {
          if (sendingRef.current || dispatch.isPending) return;
          sendingRef.current = true;
          dispatch.mutate(undefined, {
            onSettled: () => {
              sendingRef.current = false;
            },
          });
        }}
        onCancel={() => setConfirmOpen(false)}
      >
        <Space orientation="vertical" size={8} style={{ width: "100%" }}>
          <p>{t("payment.transfer.confirm.body")}</p>
          <Descriptions
            size="small"
            column={1}
            items={[
              {
                key: "order",
                label: t("payment.order.idLabel"),
                children: <TrackingCode code={order.id} />,
              },
              {
                key: "amount",
                label: t("payment.transfer.confirm.amountLabel"),
                children: <Money value={order.amountVnd} context="full" />,
              },
              {
                key: "recipient",
                label: t("payment.transfer.confirm.recipientLabel"),
                children: actor.displayName || actor.id,
              },
              {
                key: "provider",
                label: t("payment.transfer.confirm.providerLabel"),
                children: t("payment.transfer.provider.SIMULATOR"),
              },
            ]}
          />
        </Space>
      </Modal>
    </SideSection>
  );
}

/**
 * The settlement panel of an order. In QR mode (BANK_PROVIDER=PAYOS_QR) it shows the payOS QR
 * collection; otherwise the simulator transfer. While the mode is unknown nothing that moves
 * money is offered.
 */
export function BankTransferPanel({ order }: { order: PaymentOrder }) {
  const [channel, setChannel] = useState<SettlementChannel>("SIMULATOR");
  const mode = useQuery({
    queryKey: ["payment-orders", "collection-mode", order.id],
    queryFn: ({ signal }) => getCollectionMode(order.id, signal),
    retry: false,
    staleTime: 5 * 60_000,
  });
  // Same key as the payout panel, so the intent is read once.
  const intent = useQuery({
    queryKey: ["payment-orders", "bank-transfer", order.id],
    queryFn: ({ signal }) => getBankTransfer(order.id, signal),
    retry: false,
  });
  if (mode.isLoading || intent.isLoading) return <Spin />;
  const view = settlementView(mode.data, intent.data);
  if (view === "QR") return <QrCollectionPanel order={order} />;
  if (view === "PAYOUT") return <PayoutBankTransferPanel order={order} />;
  return (
    <>
      <SettlementChannelSwitch value={channel} onChange={setChannel} />
      {channel === "QR" ? (
        <QrCollectionPanel order={order} />
      ) : (
        <PayoutBankTransferPanel order={order} />
      )}
    </>
  );
}

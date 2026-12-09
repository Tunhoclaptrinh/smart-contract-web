import { useRef, useState } from "react";
import { Alert, Button, Modal, Space, Tag } from "antd";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { usePermission } from "@/shared/auth/Can";
import { useCurrentUser } from "@/shared/auth/session";
import { formatDateTime } from "@/shared/lib/format";
import {
  errorCodeOf,
  getBankTransfer,
  getCollectionMode,
  settlementView,
  reconcileBankTransfer,
  retryBankTransfer,
  sendBankTransfer,
} from "../paymentOrders";
import { QrCollectionPanel } from "./QrCollectionPanel";
import {
  SettlementChannelSwitch,
  type SettlementChannel,
} from "./SettlementChannelSwitch";

/** Read persisted bank state even after a timeout; never infer success or resend blindly. */
export function BankTransferActions({ orderId }: { orderId: string }) {
  const { t } = useTranslation("milestones");
  const canTransfer = usePermission("payments:transfer");
  const actor = useCurrentUser();
  const client = useQueryClient();
  const key = ["bank-transfer", actor.id, orderId];
  const [confirming, setConfirming] = useState(false);
  const [channel, setChannel] = useState<SettlementChannel>("SIMULATOR");
  const busy = useRef(false);
  const bank = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => getBankTransfer(orderId, signal),
    enabled: canTransfer,
    retry: false,
  });
  // QR mode (BANK_PROVIDER=PAYOS_QR): this deployment collects by QR and never sends a payout.
  const mode = useQuery({
    queryKey: ["payment-orders", "collection-mode", orderId],
    queryFn: ({ signal }) => getCollectionMode(orderId, signal),
    enabled: canTransfer,
    retry: false,
    staleTime: 5 * 60_000,
  });
  const action = useMutation({
    mutationFn: (kind: "send" | "reconcile" | "retry") =>
      kind === "send"
        ? sendBankTransfer(orderId)
        : kind === "reconcile"
          ? reconcileBankTransfer(orderId)
          : retryBankTransfer(orderId),
    onSuccess: (data) => client.setQueryData(key, data),
    onSettled: async () => {
      busy.current = false;
      setConfirming(false);
      await Promise.all([
        client.invalidateQueries({ queryKey: ["bank-transfer"] }),
        client.invalidateQueries({ queryKey: ["milestones"] }),
        client.invalidateQueries({ queryKey: ["payment-orders"] }),
        client.invalidateQueries({ queryKey: ["tasks"] }),
      ]);
    },
  });
  if (!canTransfer) return null;
  // While the mode is unknown nothing that moves money is offered.
  if (mode.isLoading || bank.isLoading) return null;
  const view = settlementView(mode.data, bank.data);
  if (view === "QR") return <QrCollectionPanel order={{ id: orderId }} />;
  if (view === "BOTH" && channel === "QR")
    return (
      <>
        <SettlementChannelSwitch value={channel} onChange={setChannel} />
        <QrCollectionPanel order={{ id: orderId }} />
      </>
    );
  const run = (kind: "send" | "reconcile" | "retry") => {
    if (busy.current) return;
    busy.current = true;
    action.mutate(kind);
  };
  const final =
    bank.data?.status === "SETTLED" || bank.data?.status === "FAILED";
  return (
    <>
      {view === "BOTH" ? (
        <SettlementChannelSwitch value={channel} onChange={setChannel} />
      ) : null}
      <Space orientation="vertical" data-testid="bank-transfer">
        {bank.data && (
          <>
            <Tag color={bank.data.status === "SETTLED" ? "success" : "warning"}>
              {t(`payment.bank.status.${bank.data.status}`)}
            </Tag>
            {bank.data.reference && (
              <span>
                {t("payment.bank.reference")}: {bank.data.reference}
              </span>
            )}
            <details>
              <summary>{t("payment.bank.history")}</summary>
              <ol>
                {bank.data.history.map((entry) => (
                  <li key={entry.number}>
                    {formatDateTime(entry.at)} · {entry.outcome}
                  </li>
                ))}
              </ol>
            </details>
          </>
        )}
        {(bank.isError || action.isError) && (
          <Alert
            type="warning"
            showIcon
            data-testid="bank-error"
            title={
              action.isError
                ? t(`payment.errors.${errorCodeOf(action.error)}`, {
                    defaultValue: t("payment.errors.UNKNOWN"),
                  })
                : t("payment.bank.unavailable")
            }
          />
        )}
        <Space wrap>
          {!bank.data && (
            <Button
              data-testid="send-bank-transfer"
              disabled={bank.isPending || bank.isError || action.isPending}
              onClick={() => setConfirming(true)}
            >
              {t("payment.bank.send")}
            </Button>
          )}
          <Button
            data-testid="reconcile-bank-transfer"
            disabled={!bank.data || final || action.isPending}
            onClick={() => run("reconcile")}
          >
            {t("payment.bank.reconcile")}
          </Button>
          <Button
            data-testid="retry-payment-delivery"
            disabled={!bank.data || final || action.isPending}
            onClick={() => run("retry")}
          >
            {t("payment.bank.retry")}
          </Button>
          <Button
            disabled={action.isPending}
            onClick={() => void bank.refetch()}
          >
            {t("payment.bank.refresh")}
          </Button>
        </Space>
        <Modal
          open={confirming}
          title={t("payment.bank.title")}
          okText={t("payment.bank.send")}
          cancelText={t("payment.create.confirm.cancel")}
          confirmLoading={action.isPending}
          onOk={() => run("send")}
          onCancel={() => setConfirming(false)}
        >
          {t("payment.bank.confirm")}
        </Modal>
      </Space>
    </>
  );
}

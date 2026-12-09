import "../i18n";
import { useEffect } from "react";
import {
  Alert,
  App as AntApp,
  Button,
  Descriptions,
  QRCode,
  Space,
  Spin,
} from "antd";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { usePermission } from "@/shared/auth/Can";
import { useCurrentUser } from "@/shared/auth/session";
import { formatDateTime } from "@/shared/lib/format";
import { Money } from "@/shared/ui/Money";
import { SideSection } from "@/shared/ui/SidePanel";
import { ToneTag } from "@/shared/ui/ToneTag";
import {
  cancelQrCollection,
  createQrCollection,
  errorCodeOf,
  getQrCollection,
  reconcileQrCollection,
  type PaymentOrder,
  type QrCollection,
} from "../paymentOrders";

const POLL_MS = 5000;

const tone = (c: QrCollection) =>
  c.status === "COLLECTED"
    ? "success"
    : c.status === "FAILED" || c.manualReconciliationRequired
      ? "danger"
      : "warning";

/**
 * payOS QR collection of one Payment Order. It shows the QR and the collection status. Whatever
 * the status, it never says the supplier was paid: a collected QR only reached the TV5 channel.
 */
export function QrCollectionPanel({
  order,
}: {
  order: Pick<PaymentOrder, "id">;
}) {
  const { t } = useTranslation("milestones");
  const { message } = AntApp.useApp();
  const actor = useCurrentUser();
  const canTransfer = usePermission("payments:transfer");
  const canAct = canTransfer && actor.role === "FINANCE_APPROVER";
  const queryClient = useQueryClient();
  const key = ["payment-orders", "qr-collection", order.id];

  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => getQrCollection(order.id, signal),
    retry: false,
  });
  const collection = query.data ?? null;
  const waiting =
    !!collection &&
    (collection.status === "PROCESSING" || collection.status === "PENDING");

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: key }),
      // PaymentOrderPanel reads the same intent through the bank-transfer endpoint.
      queryClient.invalidateQueries({
        queryKey: ["payment-orders", "bank-transfer", order.id],
      }),
    ]);
  };
  const onError = (error: unknown) => message.error(errorCodeOf(error));

  const create = useMutation({
    mutationFn: () => createQrCollection(order.id),
    onSuccess: refresh,
    onError,
  });
  const reconcile = useMutation({
    mutationFn: () => reconcileQrCollection(order.id),
    onSuccess: refresh,
    onError,
  });
  const cancel = useMutation({
    mutationFn: () => cancelQrCollection(order.id),
    onSuccess: refresh,
    onError,
  });

  // While the QR is open, ask Payment to look it up (the webhook may not reach a local machine).
  useEffect(() => {
    if (!waiting || !canAct) return;
    const timer = setInterval(() => {
      if (!reconcile.isPending) reconcile.mutate();
    }, POLL_MS);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting, canAct, order.id]);

  const closed = collection?.status === "FAILED";
  // Offer a new QR only once the current state is known: never while it is still loading.
  const canCreate =
    canAct &&
    query.isSuccess &&
    (!collection ||
      // Created but payOS never answered: no QR yet, so creating again is a safe replay.
      (collection.status === "PENDING" && !collection.qrCode) ||
      (closed && !collection.manualReconciliationRequired));

  return (
    <SideSection title={t("payment.qr.title")}>
      <Space orientation="vertical" size={12} style={{ width: "100%" }}>
        <Alert
          type="warning"
          showIcon
          data-testid="qr-collection-notice"
          title={t("payment.qr.notice")}
        />
        {query.isLoading ? <Spin /> : null}
        {collection ? (
          <>
            <Space wrap size={8}>
              <ToneTag tone={tone(collection)}>
                {t(
                  `payment.qr.states.${collection.collectionStatus ?? "PENDING"}`,
                  { defaultValue: collection.collectionStatus ?? "" },
                )}
              </ToneTag>
              <ToneTag tone="neutral">
                {t("payment.qr.supplier")}: {t("payment.qr.supplierNo")}
              </ToneTag>
            </Space>
            {waiting && collection.qrCode ? (
              <Space
                orientation="vertical"
                size={8}
                align="center"
                style={{ width: "100%" }}
              >
                <QRCode
                  value={collection.qrCode}
                  size={220}
                  data-testid="qr-code"
                />
                <span>{t("payment.qr.scan")}</span>
                {collection.checkoutUrl ? (
                  <a
                    href={collection.checkoutUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {t("payment.qr.open")}
                  </a>
                ) : null}
                <span>{t("payment.qr.waiting")}</span>
              </Space>
            ) : null}
            {collection.status === "COLLECTED" ? (
              <Alert
                type="info"
                showIcon
                data-testid="qr-collected"
                title={t("payment.qr.collected")}
              />
            ) : null}
            {closed && !collection.manualReconciliationRequired ? (
              <Alert type="info" showIcon title={t("payment.qr.closed")} />
            ) : null}
            {collection.manualReconciliationRequired ? (
              <Alert type="error" showIcon title={t("payment.qr.manual")} />
            ) : null}
            <Descriptions
              size="small"
              column={1}
              items={[
                {
                  key: "amount",
                  label: t("payment.qr.amount"),
                  children: (
                    <Money value={collection.amountVnd} context="full" />
                  ),
                },
                {
                  key: "code",
                  label: t("payment.qr.orderCode"),
                  children: collection.orderCode,
                },
                ...(collection.collectionExpiresAt && waiting
                  ? [
                      {
                        key: "exp",
                        label: t("payment.qr.expires"),
                        children: formatDateTime(
                          collection.collectionExpiresAt,
                        ),
                      },
                    ]
                  : []),
                ...(collection.paidAt
                  ? [
                      {
                        key: "paid",
                        label: t("payment.qr.paid"),
                        children: (
                          <Money
                            value={
                              collection.paidAmountVnd ?? collection.amountVnd
                            }
                            context="full"
                          />
                        ),
                      },
                      {
                        key: "at",
                        label: t("payment.qr.paidAt"),
                        children: formatDateTime(collection.paidAt),
                      },
                    ]
                  : []),
              ]}
            />
          </>
        ) : null}
        <Space wrap>
          {canCreate ? (
            <Button
              type="primary"
              loading={create.isPending}
              onClick={() => create.mutate()}
              data-testid="qr-create"
            >
              {closed ? t("payment.qr.renew") : t("payment.qr.create")}
            </Button>
          ) : null}
          {waiting && canAct ? (
            <>
              <Button
                loading={reconcile.isPending}
                onClick={() => reconcile.mutate()}
                data-testid="qr-reconcile"
              >
                {t("payment.qr.reconcile")}
              </Button>
              <Button
                danger
                loading={cancel.isPending}
                onClick={() => cancel.mutate()}
                data-testid="qr-cancel"
              >
                {t("payment.qr.cancel")}
              </Button>
            </>
          ) : null}
        </Space>
        {!canAct ? <span>{t("payment.qr.onlyFinanceApprover")}</span> : null}
      </Space>
    </SideSection>
  );
}

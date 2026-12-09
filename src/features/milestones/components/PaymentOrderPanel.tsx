import "../i18n";
import { Card, Descriptions, Divider, Space, Tag } from "antd";
import {
  CheckCircleFilled,
  CloseCircleFilled,
  ClockCircleFilled,
  InfoCircleFilled,
} from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { formatDateTime } from "@/shared/lib/format";
import { DecisionTag } from "@/shared/ui/DomainTags";
import { Money } from "@/shared/ui/Money";
import { TechnicalDetails, TrackingCode } from "@/shared/ui/TechnicalInfo";
import { BankTransferActions } from "./BankTransferActions";
import { getBankTransfer, type PaymentOrder } from "../paymentOrders";

/** A part of the old instruction that payment cannot give yet. */
function Unsupported() {
  const { t } = useTranslation("milestones");
  return <Tag color="default">{t("payment.unsupported")}</Tag>;
}

/** The confirmed order and the bank instruction, whose settlement is tracked separately. */
export function PaymentOrderPanel({
  order,
  buyerName,
  hideBankActions = false,
  trackTransfer = false,
}: {
  order: PaymentOrder;
  /** Name of the buyer when execution gave it; the order itself carries only the organization id. */
  buyerName?: string;
  /** True when the parent screen renders `BankTransferPanel` separately to avoid duplicate actions. */
  hideBankActions?: boolean;
  /**
   * Display only: read the bank transfer (same query key as `BankTransferPanel`, so the
   * request is shared) and describe the order by it. The order itself stays `APPROVED`;
   * only the bank transfer knows whether the money has moved.
   */
  trackTransfer?: boolean;
}) {
  const { t } = useTranslation("milestones");
  const transferQuery = useQuery({
    queryKey: ["payment-orders", "bank-transfer", order.id],
    queryFn: ({ signal }) => getBankTransfer(order.id, signal),
    enabled: trackTransfer,
    retry: false,
  });
  const transferStatus = trackTransfer ? transferQuery.data?.status : undefined;
  const tone = transferStatus
    ? transferStatus === "SETTLED"
      ? "success"
      : transferStatus === "FAILED"
        ? "error"
        : transferStatus === "COLLECTED"
          ? "info"
          : "warning"
    : order.status === "FAILED"
      ? "error"
      : order.status === "APPROVED"
        ? "info"
        : order.status === "SENT"
          ? "success"
          : "warning";
  const title = transferStatus
    ? t(`payment.order.transferState.${transferStatus}`)
    : t(`payment.order.state.${order.status}`);
  const color = {
    success: "#16a34a",
    error: "#dc2626",
    warning: "#d97706",
    info: "#2563eb",
  }[tone];
  const Icon = {
    success: CheckCircleFilled,
    error: CloseCircleFilled,
    warning: ClockCircleFilled,
    info: InfoCircleFilled,
  }[tone];
  // A neutral card: only the status line carries colour, so the facts below stay readable.
  return (
    <Card size="small" data-testid="payment-instruction">
      <div
        role="status"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          fontWeight: 600,
        }}
      >
        <Icon style={{ color, fontSize: 18 }} />
        <span style={{ color }}>{title}</span>
      </div>
      <Divider style={{ margin: "12px 0" }} />
      {
        <Space orientation="vertical" size={8} style={{ width: "100%" }}>
          <Descriptions
            size="small"
            column={1}
            items={[
              {
                key: "decision",
                label: t("instruction.decision"),
                children: <DecisionTag decision={order.decision.decision} />,
              },
              {
                key: "amount",
                label: t("instruction.amount"),
                children: <Money value={order.amountVnd} context="full" />,
              },
              {
                key: "due",
                label: t("instruction.due"),
                children: <Unsupported />,
              },
              {
                key: "interest",
                label: t("instruction.interest"),
                children: <Unsupported />,
              },
              {
                key: "total",
                label: t("instruction.total"),
                children: (
                  <b data-testid="instruction-total">
                    <Money value={order.amountVnd} context="full" />
                  </b>
                ),
              },
              {
                key: "parties",
                label: t("instruction.parties"),
                children: buyerName ?? order.organizationId,
              },
              {
                key: "created",
                label: t("instruction.createdBy"),
                children: t("payment.order.createdBy", {
                  by: order.createdBy,
                  at: formatDateTime(order.createdAt),
                }),
              },
            ]}
          />
          <span>{t("payment.order.lateUnsupported")}</span>
          {hideBankActions ? null : <BankTransferActions orderId={order.id} />}
          {/* The digest proves which decision the order carries; it is for tracing, not reading. */}
          <TechnicalDetails
            items={[
              {
                key: "digest",
                label: t("instruction.digest"),
                value: <TrackingCode code={order.decision.decisionSha256} />,
              },
            ]}
          />
        </Space>
      }
    </Card>
  );
}

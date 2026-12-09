import "../i18n";
import { Alert, Descriptions, Space, Tag } from "antd";
import { useTranslation } from "react-i18next";
import { formatDateTime } from "@/shared/lib/format";
import { DecisionTag } from "@/shared/ui/DomainTags";
import { Money } from "@/shared/ui/Money";
import { TechnicalDetails, TrackingCode } from "@/shared/ui/TechnicalInfo";
import { BankTransferActions } from "./BankTransferActions";
import type { PaymentOrder } from "../paymentOrders";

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
}: {
  order: PaymentOrder;
  /** Name of the buyer when execution gave it; the order itself carries only the organization id. */
  buyerName?: string;
  /** True when the parent screen renders `BankTransferPanel` separately to avoid duplicate actions. */
  hideBankActions?: boolean;
}) {
  const { t } = useTranslation("milestones");
  const tone =
    order.status === "FAILED"
      ? "error"
      : order.status === "APPROVED"
        ? "info"
        : order.status === "SENT"
          ? "success"
          : "warning";
  return (
    <Alert
      type={tone}
      showIcon
      data-testid="payment-instruction"
      title={t(`payment.order.state.${order.status}`)}
      description={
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
    />
  );
}

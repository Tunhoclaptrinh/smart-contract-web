import "../registerLocales";
import { Checkbox, Descriptions, Tag } from "antd";
import { useTranslation } from "react-i18next";
import { formatDecimalString, formatMoney } from "@/shared/lib/format";
import { useContractTypes } from "../hooks/useCatalog";
import { useOrganizations } from "../hooks/useOrganizationNames";
import { formatDay } from "../lib/dates";
import type { Contract } from "../types";
import { StepSection } from "./StepSection";
import styles from "./SendReview.module.css";

/** "8.00" reads "8%", "0.10" reads "0,1%": no trailing zeros after the comma. */
const percent = (value: string) =>
  `${formatDecimalString(value).replace(/,(\d*?)0+$/, (_, kept: string) => (kept ? `,${kept}` : ""))}%`;

/**
 * The last look before sending to sign, in place of a separate terms review step: the terms and
 * milestones as saved, and the drafter's word that they checked them against the contract text
 * (the reader already showed each term's sentence in the file while drafting). Sending waits for
 * the tick.
 */
export function SendReview({
  contract,
  confirmed,
  onConfirm,
}: {
  contract: Contract;
  confirmed: boolean;
  onConfirm: (confirmed: boolean) => void;
}) {
  const { t } = useTranslation("contracts");
  const { t: td } = useTranslation("domain");
  const types = useContractTypes();
  const { items: organizations } = useOrganizations();
  // The name stored with the terms, else the company's own name: never its long id.
  const supplier =
    contract.supplierName ??
    organizations.find((org) => org.id === contract.supplierId)?.name ??
    contract.supplierId ??
    "—";
  // A milestone of the rule set reads as its type does above; "Mốc khác" keeps the drafter's name.
  const milestoneName = (m: Contract["milestones"][number]) =>
    m.type === "OTHER"
      ? m.name
      : td(`milestoneType.${m.type}`, { defaultValue: m.name });
  const late = [
    t("draft.sendReview.grace", { count: contract.graceDays }),
    t("draft.sendReview.rate", { rate: percent(contract.penaltyRatePct) }),
    t("draft.sendReview.cap", { cap: percent(contract.maxPenaltyPct) }),
  ].join(" · ");
  const payment =
    contract.paymentTermDays === null
      ? t("draft.sendReview.noPaymentTerms")
      : [
          t("draft.sendReview.days", { count: contract.paymentTermDays }),
          contract.latePaymentRatePct &&
            t("draft.sendReview.interest", {
              rate: percent(contract.latePaymentRatePct),
            }),
        ]
          .filter(Boolean)
          .join(" · ");

  return (
    <StepSection title={t("draft.sendReview.title")}>
      <div className={styles.review} data-testid="send-review">
        <Descriptions
          size="small"
          bordered
          column={{ xs: 1, md: 2 }}
          items={[
            {
              key: "supplier",
              label: t("draft.sendReview.supplier"),
              children: (
                <>
                  {supplier}
                  {contract.pendingSupplier ? (
                    <Tag color="gold" style={{ marginInlineStart: 8 }}>
                      {t("draft.pendingSupplier.tag")}
                    </Tag>
                  ) : null}
                </>
              ),
            },
            {
              key: "type",
              label: t("draft.sendReview.type"),
              children: types.nameOf(contract.type),
            },
            {
              key: "value",
              label: t("draft.sendReview.value"),
              children: formatMoney(contract.valueVnd),
            },
            {
              key: "period",
              label: t("draft.sendReview.period"),
              children: `${formatDay(contract.startDate)} – ${formatDay(contract.endDate)}`,
            },
            {
              key: "policy",
              label: t("draft.sendReview.policy"),
              children: td(`policy.${contract.approvalPolicy}`),
            },
            {
              key: "late",
              label: t("draft.sendReview.late"),
              children: late,
            },
            {
              key: "payment",
              label: t("draft.sendReview.payment"),
              children: payment,
            },
            {
              key: "document",
              label: t("draft.sendReview.document"),
              children:
                contract.document?.name ?? t("draft.sendReview.noDocument"),
            },
            {
              key: "milestones",
              label: t("draft.sendReview.milestones", {
                count: contract.milestones.length,
              }),
              span: "filled",
              children: (
                <ol className={styles.milestones}>
                  {contract.milestones.map((m) => (
                    <li key={m.sequence}>
                      <span className={styles.milestoneName}>
                        {milestoneName(m)}
                      </span>
                      <span className={styles.milestoneMeta}>
                        {percent(m.paymentPercent)} ·{" "}
                        {formatMoney(m.plannedVnd)} · {formatDay(m.dueDate)}
                      </span>
                    </li>
                  ))}
                </ol>
              ),
            },
          ]}
        />
        <Checkbox
          className={styles.confirm}
          checked={confirmed}
          onChange={(event) => onConfirm(event.target.checked)}
          data-testid="send-confirm"
        >
          {t("draft.sendReview.confirm")}
        </Checkbox>
      </div>
    </StepSection>
  );
}

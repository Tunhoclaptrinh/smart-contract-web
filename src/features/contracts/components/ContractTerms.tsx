import { useTranslation } from "react-i18next";
import { Descriptions, Empty, List, Space, Typography } from "antd";
import { formatDecimalString } from "@/shared/lib/format";
import { formatDay } from "../lib/dates";
import { toMemberRows } from "../lib/members";
import type { Contract } from "../types";
import { MilestoneBuilder } from "./MilestoneBuilder";
import { StepSection } from "./StepSection";

/** The terms of a contract as the parties review them, read-only. */
export function ContractTerms({ contract }: { contract: Contract }) {
  const { t } = useTranslation("contracts");
  const { t: td } = useTranslation("domain");
  return (
    <StepSection title={t("review.terms.title")}>
      <Descriptions
        size="small"
        column={{ xs: 1, md: 2, lg: 1, xl: 2 }}
        items={[
          {
            key: "buyer",
            label: t("review.terms.buyer"),
            children: contract.organizationId,
          },
          {
            key: "supplier",
            label: t("review.terms.supplier"),
            children: contract.supplierId,
          },
          {
            key: "type",
            label: t("review.terms.type"),
            children: td(`contractType.${contract.type}`),
          },
          {
            key: "value",
            label: t("review.terms.value"),
            children: t("review.terms.valueVnd", {
              value: formatDecimalString(contract.valueVnd),
            }),
          },
          {
            key: "period",
            label: t("review.terms.period"),
            children: `${formatDay(contract.startDate)} – ${formatDay(contract.endDate)}`,
          },
          {
            key: "policy",
            label: t("review.terms.policy"),
            children: td(`policy.${contract.approvalPolicy}`),
          },
          {
            key: "penalty",
            label: t("review.terms.penalty"),
            children: t("review.terms.penaltyValue", {
              grace: contract.graceDays,
              rate: contract.penaltyRatePct,
              cap: contract.maxPenaltyPct,
            }),
          },
          {
            key: "payment",
            label: t("review.terms.payment"),
            children:
              contract.paymentTermDays === null
                ? t("review.terms.noPayment")
                : t("review.terms.paymentValue", {
                    days: contract.paymentTermDays,
                    rate: contract.latePaymentRatePct,
                  }),
          },
          {
            key: "version",
            label: t("review.terms.version"),
            children: contract.version,
          },
        ]}
      />
    </StepSection>
  );
}

/** The milestones cut from the workflow, as saved; the drafting page edits them. */
export function ContractMilestones({ contract }: { contract: Contract }) {
  const { t } = useTranslation("contracts");
  return (
    <StepSection title={t("review.milestones.title")}>
      <MilestoneBuilder value={contract.milestones} disabled>
        <MilestoneBuilder.Table />
      </MilestoneBuilder>
    </StepSection>
  );
}

/** Who works on the contract, with the milestones each executes or approves, and who signs. */
export function ContractPeople({ contract }: { contract: Contract }) {
  const { t } = useTranslation("contracts");
  const { t: td } = useTranslation("domain");
  const duties = (executes: number[], approves: number[]) =>
    [
      executes.length
        ? t("review.people.executes", { list: executes.join(", ") })
        : null,
      approves.length
        ? t("review.people.approves", { list: approves.join(", ") })
        : null,
    ]
      .filter(Boolean)
      .join("; ") || t("review.people.noDuty");

  return (
    <StepSection title={t("review.people.title")}>
      <Space orientation="vertical" size={16} style={{ width: "100%" }}>
        <List
          size="small"
          header={
            <Typography.Text strong>
              {t("review.people.members")}
            </Typography.Text>
          }
          dataSource={toMemberRows(contract.members)}
          renderItem={(row) => (
            <List.Item data-testid="review-member">
              <List.Item.Meta
                title={`${row.userId} (${td(`side.${row.party}`)})`}
                description={duties(row.executes, row.approves)}
              />
            </List.Item>
          )}
        />
        <div>
          <Typography.Text strong>{t("review.people.signers")}</Typography.Text>
          {contract.signers.length ? (
            <ol style={{ margin: "8px 0 0", paddingInlineStart: 20 }}>
              {contract.signers.map((signer, index) => (
                <li key={index}>
                  {signer.userId} ({td(`side.${signer.party}`)})
                </li>
              ))}
            </ol>
          ) : (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={t("review.people.noSigners")}
            />
          )}
        </div>
      </Space>
    </StepSection>
  );
}

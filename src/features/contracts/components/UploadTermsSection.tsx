import "../registerLocales";
import { Col, Divider, Form, Input, InputNumber, Row, Select } from "antd";
import { useTranslation } from "react-i18next";
import { LEGAL_PENALTY_CAP_PCT } from "@scw/contracts";
import type { TermsFormState } from "../hooks/useTermsForm";
import type { ApprovalPolicy } from "../types";
import { formatMoney } from "@/shared/lib/format";
import { HelpLabel } from "./HelpLabel";
import styles from "./ContractUploadForm.module.css";

interface UploadTermsSectionProps {
  form: TermsFormState;
  options: { policies: ApprovalPolicy[] };
}

/**
 * Approval policy, late-delivery penalty terms and the buyer's payment term (ported from CodeCash
 * `UploadTermsSection`). BTL: the cap field names the legal cap of the commercial profile (P1); an
 * empty payment term means no late-payment terms (P2), as on CodeCash.
 */
export function UploadTermsSection({ form, options }: UploadTermsSectionProps) {
  const { t } = useTranslation("contracts");
  const { t: td } = useTranslation("domain");
  const { value, set, feedback, placeholder, tier } = form;
  // A tier that leaves some policy out is said under the field, with what it allows.
  const limited =
    tier && options.policies.some((policy) => !tier.policies.includes(policy))
      ? tier
      : undefined;
  return (
    <>
      <Divider className={styles.divider} titlePlacement="start">
        {t("contractUpload.sections.terms")}
      </Divider>
      <Row gutter={16}>
        <Col xs={24}>
          <Form.Item
            {...feedback("approvalPolicy")}
            extra={
              limited
                ? t("draft.terms.tierHint", {
                    amount: formatMoney(limited.aboveVnd),
                    policies: limited.policies
                      .map((policy) => td(`policy.${policy}`))
                      .join(", "),
                  })
                : undefined
            }
            label={
              value.approvalPolicy ? (
                <HelpLabel
                  label={t("contractUpload.form.policy.label")}
                  hint={td(`policyHint.${value.approvalPolicy}`)}
                />
              ) : (
                t("contractUpload.form.policy.label")
              )
            }
            required
          >
            <Select<ApprovalPolicy>
              placeholder={placeholder("policy")}
              value={value.approvalPolicy}
              onChange={(policy) => set("approvalPolicy", policy)}
              options={options.policies.map((policy) => ({
                value: policy,
                label: td(`policy.${policy}`),
                // Out of the value's tier: shown, not chosen (the service refuses it).
                disabled: !!limited && !limited.policies.includes(policy),
              }))}
            />
          </Form.Item>
        </Col>
        <Col xs={24} sm={8}>
          <Form.Item
            label={t("contractUpload.form.penalty.grace")}
            {...feedback("graceDays")}
          >
            <InputNumber
              min={0}
              precision={0}
              placeholder={placeholder("grace")}
              max={60}
              value={value.graceDays}
              style={{ width: "100%" }}
              // Cleared, the field is empty and the required check names it.
              onChange={(grace) => set("graceDays", grace as number)}
            />
          </Form.Item>
        </Col>
        <Col xs={24} sm={8}>
          <Form.Item
            label={t("contractUpload.form.penalty.rate")}
            {...feedback("penaltyRatePct")}
          >
            <Input
              value={value.penaltyRatePct}
              placeholder={placeholder("rate")}
              inputMode="decimal"
              suffix="%"
              onChange={(event) => set("penaltyRatePct", event.target.value)}
            />
          </Form.Item>
        </Col>
        <Col xs={24} sm={8}>
          <Form.Item
            label={t("contractUpload.form.penalty.cap")}
            extra={t("draft.terms.legalCap", { cap: LEGAL_PENALTY_CAP_PCT })}
            {...feedback("maxPenaltyPct")}
          >
            <Input
              data-testid="terms-max-penalty"
              value={value.maxPenaltyPct}
              placeholder={placeholder("cap")}
              inputMode="decimal"
              suffix="%"
              onChange={(event) => set("maxPenaltyPct", event.target.value)}
            />
          </Form.Item>
        </Col>
        <Col xs={24} sm={12}>
          <Form.Item
            label={
              <HelpLabel
                label={t("contractUpload.form.payment.term")}
                hint={t("contractUpload.form.payment.termHint")}
              />
            }
            {...feedback("paymentTermDays")}
          >
            <InputNumber
              min={1}
              max={180}
              precision={0}
              placeholder={placeholder("paymentTerm")}
              value={value.paymentTermDays ?? undefined}
              style={{ width: "100%" }}
              onChange={(days) => set("paymentTermDays", days ?? undefined)}
            />
          </Form.Item>
        </Col>
        <Col xs={24} sm={12}>
          <Form.Item
            label={
              <HelpLabel
                label={t("contractUpload.form.payment.rate")}
                hint={t("contractUpload.form.payment.rateHint")}
              />
            }
            {...feedback("latePaymentRatePct")}
          >
            <Input
              value={value.latePaymentRatePct ?? ""}
              placeholder={placeholder("latePaymentRate")}
              inputMode="decimal"
              suffix={t("contractUpload.form.payment.rateSuffix")}
              onChange={(event) =>
                set("latePaymentRatePct", event.target.value || undefined)
              }
            />
          </Form.Item>
        </Col>
      </Row>
    </>
  );
}

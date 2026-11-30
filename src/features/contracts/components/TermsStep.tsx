import { useCallback, useEffect } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Col,
  DatePicker,
  Form,
  Input,
  InputNumber,
  Row,
  Select,
  Switch,
} from "antd";
import { formatDecimalString } from "@/shared/lib/format";
import { StepSection } from "./StepSection";
import { LEGAL_PENALTY_CAP_PCT } from "@scw/contracts";
import { termProblems, type TermsForm } from "../lib/draftForm";
import { useErrorText } from "../lib/errorText";
import type { ContractTemplate, ContractType, ApprovalPolicy } from "../types";

const TYPES: ContractType[] = [
  "GOODS_SUPPLY",
  "SERVICES",
  "SOFTWARE_IMPLEMENTATION",
  "MAINTENANCE",
];
const POLICIES: ApprovalPolicy[] = [
  "AUTO_IF_ALL_CONDITIONS",
  "SINGLE_BUYER_APPROVAL",
  "DUAL_APPROVAL",
  "FINANCE_PLUS_OWNER",
];

interface Props {
  /** Active templates; the picker shows only while the draft is new. */
  templates: ContractTemplate[];
  initial: Partial<TermsForm>;
  /** The draft exists: its template is fixed. */
  saved: boolean;
  /** Fields the service refused, by form field (`fieldProblems`). */
  problems: Record<string, string>;
  busy: boolean;
  onChange?: (values: TermsForm) => void;
  onSubmit: (values: TermsForm) => void;
}

/**
 * Step 1: who, how much, how long, and the penalty and payment terms. The legal cap and the late
 * payment basis sit next to their fields, so a drafter sees why a value is refused; the service
 * checks every rule again (BR-A05, P1, P2).
 */
export function TermsStep({
  templates,
  initial,
  saved,
  problems,
  busy,
  onChange,
  onSubmit,
}: Props) {
  const { t } = useTranslation("contracts");
  const { t: td } = useTranslation("domain");
  const [form] = Form.useForm<TermsForm>();
  const paymentTerms = Form.useWatch("paymentTerms", form);

  const errorText = useErrorText();
  /** Marks every listed field at once: the shared rules before sending, the service's after. */
  const mark = useCallback(
    (found: Record<string, string>) =>
      form.setFields(
        Object.entries(found).map(([name, code]) => ({
          name: name as keyof TermsForm,
          errors: [errorText(code) ?? ""],
        })),
      ),
    [form, errorText],
  );
  useEffect(() => mark(problems), [mark, problems]);
  const submit = (values: TermsForm) => {
    const found = termProblems(values);
    if (Object.keys(found).length) mark(found);
    else onSubmit(values);
  };

  const required = { required: true, message: t("errors.REQUIRED") };
  const tooLong = (max: number) => ({
    max,
    message: t("errors.TOO_LONG", { max }),
  });
  const pickTemplate = (id: string) => {
    const template = templates.find((item) => item.id === id);
    if (template)
      form.setFieldsValue({
        type: template.contractType,
        approvalPolicy: template.approvalPolicy,
        graceDays: template.graceDays,
        penaltyRatePct: template.penaltyRatePct,
        maxPenaltyPct: template.maxPenaltyPct,
      });
  };

  return (
    <Form<TermsForm>
      form={form}
      layout="vertical"
      initialValues={initial}
      onValuesChange={(_, values) => onChange?.(values)}
      onFinish={submit}
      requiredMark="optional"
      data-testid="terms-form"
    >
      <StepSection title={t("draft.terms.parties")}>
        <Row gutter={16}>
          <Col xs={24} md={12}>
            <Form.Item
              name="templateId"
              label={t("draft.terms.template")}
              extra={t("draft.terms.templateHint")}
              rules={[required]}
            >
              <Select
                disabled={saved}
                onChange={pickTemplate}
                options={templates.map((item) => ({
                  value: item.id,
                  label: item.name,
                }))}
                data-testid="terms-template"
              />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item
              name="type"
              label={t("draft.terms.type")}
              extra={t("draft.terms.typeHint")}
              rules={[required]}
            >
              <Select
                options={TYPES.map((value) => ({
                  value,
                  label: td(`contractType.${value}`),
                }))}
              />
            </Form.Item>
          </Col>
          <Col xs={24} md={16}>
            <Form.Item
              name="title"
              label={t("draft.terms.title")}
              rules={[required, tooLong(250)]}
            >
              <Input
                placeholder={t("draft.terms.titlePlaceholder")}
                data-testid="terms-title"
              />
            </Form.Item>
          </Col>
          <Col xs={24} md={8}>
            <Form.Item
              name="supplierId"
              label={t("draft.terms.supplierId")}
              rules={[required, tooLong(60)]}
            >
              <Input
                placeholder={t("draft.terms.supplierPlaceholder")}
                data-testid="terms-supplier"
              />
            </Form.Item>
          </Col>
        </Row>
      </StepSection>

      <StepSection title={t("draft.terms.money")}>
        <Row gutter={16}>
          <Col xs={24} md={8}>
            <Form.Item
              name="valueVnd"
              label={t("draft.terms.valueVnd")}
              rules={[required]}
            >
              {/* Whole VND kept as a string (no float), grouped as the user reads it. */}
              <InputNumber<string>
                stringMode
                min="1"
                precision={0}
                controls={false}
                formatter={(value) =>
                  value ? formatDecimalString(String(value)) : ""
                }
                parser={(text) => (text ?? "").replace(/\D/g, "")}
                style={{ width: "100%" }}
                data-testid="terms-value"
              />
            </Form.Item>
          </Col>
          <Col xs={24} md={10}>
            <Form.Item
              name="period"
              label={t("draft.terms.period")}
              rules={[required]}
            >
              <DatePicker.RangePicker
                format="DD/MM/YYYY"
                style={{ width: "100%" }}
              />
            </Form.Item>
          </Col>
          <Col xs={24} md={6}>
            <Form.Item
              name="approvalPolicy"
              label={t("draft.terms.approvalPolicy")}
              rules={[required]}
            >
              <Select
                options={POLICIES.map((value) => ({
                  value,
                  label: td(`policy.${value}`),
                }))}
              />
            </Form.Item>
          </Col>
        </Row>
      </StepSection>

      <StepSection title={t("draft.terms.penalty")}>
        <Row gutter={16}>
          <Col xs={24} md={6}>
            <Form.Item
              name="graceDays"
              label={t("draft.terms.graceDays")}
              rules={[required]}
            >
              <InputNumber min={0} max={60} style={{ width: "100%" }} />
            </Form.Item>
          </Col>
          <Col xs={24} md={8}>
            <Form.Item
              name="penaltyRatePct"
              label={t("draft.terms.penaltyRatePct")}
              rules={[required]}
            >
              <Input inputMode="decimal" />
            </Form.Item>
          </Col>
          <Col xs={24} md={10}>
            <Form.Item
              name="maxPenaltyPct"
              label={t("draft.terms.maxPenaltyPct")}
              extra={t("draft.terms.legalCap", { cap: LEGAL_PENALTY_CAP_PCT })}
              rules={[required]}
            >
              <Input inputMode="decimal" data-testid="terms-max-penalty" />
            </Form.Item>
          </Col>
        </Row>
      </StepSection>

      <StepSection title={t("draft.terms.payment")}>
        <Form.Item
          name="paymentTerms"
          label={t("draft.terms.paymentTerms")}
          valuePropName="checked"
          extra={t("draft.terms.latePaymentBasis")}
        >
          <Switch data-testid="terms-payment-switch" />
        </Form.Item>
        {paymentTerms ? (
          <Row gutter={16}>
            <Col xs={24} md={8}>
              <Form.Item
                name="paymentTermDays"
                label={t("draft.terms.paymentTermDays")}
                rules={[required]}
              >
                <InputNumber min={1} max={180} style={{ width: "100%" }} />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item
                name="latePaymentRatePct"
                label={t("draft.terms.latePaymentRatePct")}
                rules={[required]}
              >
                <Input inputMode="decimal" />
              </Form.Item>
            </Col>
          </Row>
        ) : null}
      </StepSection>

      <Button
        type="primary"
        htmlType="submit"
        loading={busy}
        data-testid="terms-submit"
      >
        {t(saved ? "draft.terms.save" : "draft.terms.create")}
      </Button>
    </Form>
  );
}

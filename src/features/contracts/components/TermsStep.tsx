import { useCallback, useEffect } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Col,
  DatePicker,
  Flex,
  Form,
  Input,
  InputNumber,
  Row,
  Select,
  Switch,
  Typography,
} from "antd";
import { useCurrentUser } from "@/shared/auth/session";
import { DemoFillButton, fillEmptyInputs } from "@/shared/ui/DemoFillButton";
import { MoneyInput } from "@/shared/ui/MoneyInput";
import { SplitView } from "@/shared/ui/SplitView";
import { useOrganizations } from "../hooks/useOrganizationNames";
import { ContractPreview } from "./ContractPreview";
import { StepSection } from "./StepSection";
import { UploadDocumentSection } from "./UploadDocumentSection";
import type { ContractDocumentsState } from "../hooks/useContractDocuments";
import { LEGAL_PENALTY_CAP_PCT } from "@scw/contracts";
import { DEMO_TERMS, termProblems, type TermsForm } from "../lib/draftForm";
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

const DAY = "YYYY-MM-DD";

interface Props {
  /** The saved draft's code, shown on the preview. */
  code?: string;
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
  /** CodeCash's document section: the contract's own text, its file and appendices. */
  documents?: ContractDocumentsState;
}

/**
 * Step 1: who, how much, how long, and the penalty and payment terms. The legal cap and the late
 * payment basis sit next to their fields, so a drafter sees why a value is refused; the service
 * checks every rule again (BR-A05, P1, P2).
 */
export function TermsStep({
  code,
  templates,
  initial,
  saved,
  problems,
  busy,
  onChange,
  onSubmit,
  documents,
}: Props) {
  const { t } = useTranslation("contracts");
  const { t: td } = useTranslation("domain");
  const [form] = Form.useForm<TermsForm>();
  const paymentTerms = Form.useWatch("paymentTerms", form);
  // Everything typed so far, for the document preview beside the form.
  const values = Form.useWatch([], form) as Partial<TermsForm> | undefined;
  const user = useCurrentUser();
  const { items: organizations, nameOf } = useOrganizations();
  const suppliers = organizations.filter(
    (org) => org.kind === "SUPPLIER" && org.id !== user.organizationId,
  );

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
  // Demo data only fills what is still empty, never saves (DemoFillButton).
  const fillDemo = () => {
    const current = form.getFieldsValue(true) as TermsForm;
    const next = fillEmptyInputs(current, {
      ...DEMO_TERMS(t("draft.terms.demoTitle")),
      ...(suppliers[0] && { supplierId: suppliers[0].id }),
    });
    form.setFieldsValue(next);
    onChange?.(next);
  };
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

  const half = { xs: 24, md: 12 };
  const third = { xs: 24, md: 8 };
  const formPanel = (
    <Form<TermsForm>
      form={form}
      layout="vertical"
      initialValues={initial}
      onValuesChange={(_, all) => onChange?.(all)}
      onFinish={submit}
      data-testid="terms-form"
    >
      <Flex justify="space-between" align="center" style={{ marginBottom: 12 }}>
        <Typography.Title level={5} style={{ margin: 0 }}>
          {t("draft.terms.info")}
        </Typography.Title>
        <DemoFillButton onClick={fillDemo} />
      </Flex>
      <Row gutter={16}>
        <Col {...half}>
          <Form.Item
            name="type"
            label={t("draft.terms.type")}
            tooltip={t("draft.terms.typeHint")}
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
        <Col {...half}>
          <Form.Item
            name="templateId"
            label={t("draft.terms.template")}
            tooltip={t("draft.terms.templateHint")}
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
        <Col span={24}>
          <Form.Item
            name="title"
            label={t("draft.terms.title")}
            rules={[required, tooLong(250)]}
          >
            <Input
              showCount
              maxLength={250}
              placeholder={t("draft.terms.titlePlaceholder")}
              data-testid="terms-title"
            />
          </Form.Item>
        </Col>
        <Col span={24}>
          <Form.Item
            name="supplierId"
            label={t("draft.terms.supplierId")}
            rules={[required, tooLong(60)]}
          >
            {/* Pick by name when companies may be read; otherwise type the supplier's code. */}
            {suppliers.length ? (
              <Select
                showSearch
                optionFilterProp="label"
                placeholder={t("draft.terms.supplierPick")}
                options={suppliers.map((org) => ({
                  value: org.id,
                  label: nameOf(org.id),
                }))}
                data-testid="terms-supplier"
              />
            ) : (
              <Input
                placeholder={t("draft.terms.supplierPlaceholder")}
                data-testid="terms-supplier"
              />
            )}
          </Form.Item>
        </Col>
        <Col {...half}>
          <Form.Item
            name="valueVnd"
            label={t("draft.terms.valueVnd")}
            rules={[required]}
          >
            {/* Whole VND kept as a string (no float), grouped as the user reads it. */}
            <MoneyInput
              aria-label={t("draft.terms.valueVnd")}
              data-testid="terms-value"
            />
          </Form.Item>
        </Col>
        <Col {...half}>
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
      </Row>

      <StepSection title={t("draft.terms.penalty")}>
        <Row gutter={16}>
          <Col {...third}>
            <Form.Item
              name="graceDays"
              label={t("draft.terms.graceDays")}
              rules={[required]}
            >
              <InputNumber
                min={0}
                max={60}
                suffix={t("draft.terms.unitDays")}
                style={{ width: "100%" }}
              />
            </Form.Item>
          </Col>
          <Col {...third}>
            <Form.Item
              name="penaltyRatePct"
              label={t("draft.terms.penaltyRatePct")}
              rules={[required]}
            >
              <Input inputMode="decimal" suffix="%" />
            </Form.Item>
          </Col>
          <Col {...third}>
            <Form.Item
              name="maxPenaltyPct"
              label={t("draft.terms.maxPenaltyPct")}
              extra={t("draft.terms.legalCap", { cap: LEGAL_PENALTY_CAP_PCT })}
              rules={[required]}
            >
              <Input
                inputMode="decimal"
                suffix="%"
                data-testid="terms-max-penalty"
              />
            </Form.Item>
          </Col>
        </Row>
      </StepSection>

      <StepSection title={t("draft.terms.payment")}>
        <Row gutter={16}>
          <Col span={24}>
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
            <Col {...half}>
              <Form.Item
                name="paymentTermDays"
                label={t("draft.terms.paymentTermDays")}
                rules={[required]}
              >
                <InputNumber
                  min={1}
                  max={180}
                  suffix={t("draft.terms.unitDays")}
                  style={{ width: "100%" }}
                />
              </Form.Item>
            </Col>
            <Col {...half}>
              <Form.Item
                name="latePaymentRatePct"
                label={t("draft.terms.latePaymentRatePct")}
                rules={[required]}
              >
                <Input inputMode="decimal" suffix={t("draft.terms.unitYear")} />
              </Form.Item>
            </Col>
          </Row>
        ) : null}
      </StepSection>

      {documents ? <UploadDocumentSection form={documents} /> : null}

      <Flex justify="flex-end">
        <Button
          type="primary"
          htmlType="submit"
          loading={busy}
          data-testid="terms-submit"
        >
          {t(saved ? "draft.terms.save" : "draft.terms.create")}
        </Button>
      </Flex>
    </Form>
  );

  const [start, end] = values?.period ?? [];
  return (
    <SplitView
      storageKey="contract-draft-terms"
      defaultStart="46%"
      // On a phone the form comes first; the document follows it.
      stackEndFirst
      start={
        <ContractPreview
          terms={{
            code,
            title: values?.title,
            type: values?.type,
            buyer: user.roleChipOrganization || user.organizationId,
            supplier: values?.supplierId
              ? nameOf(values.supplierId)
              : undefined,
            valueVnd: values?.valueVnd,
            startDate: start?.format(DAY),
            endDate: end?.format(DAY),
            graceDays: values?.graceDays,
            penaltyRatePct: values?.penaltyRatePct,
            maxPenaltyPct: values?.maxPenaltyPct,
            paymentTermDays: values?.paymentTerms
              ? values.paymentTermDays
              : null,
            latePaymentRatePct: values?.latePaymentRatePct,
            documentBody: documents?.value.documentBody,
          }}
        />
      }
      end={formPanel}
    />
  );
}

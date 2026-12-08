import "../registerLocales";
import { Col, Form, Input, Row, Select, Space } from "antd";
import dayjs from "dayjs";
import { useTranslation } from "react-i18next";
import { MoneyInput } from "@/shared/ui/MoneyInput";
import { TITLE_MAX_LENGTH } from "../lib/uploadDraft";
import type { TermsFormState } from "../hooks/useTermsForm";
import type { ContractTemplate, ContractType, Workflow } from "../types";

/** What the drafter may pick (CodeCash `UploadFormOptions`, the parts the BTL has). */
export interface UploadFormOptions {
  /** The active contract types, named (`GET /templates/contract-types`). */
  types: { value: ContractType; label: string }[];
  /** The active milestone templates; the step offers those of the type picked. */
  workflows: Workflow[];
  /** How many milestones the contract file gave: step 2 takes them instead of the schedule. */
  fromFile?: number | null;
  templates: ContractTemplate[];
  suppliers: { id: string; name: string }[];
  /** The buyer's people who may review the digitised terms; the BTL has no directory beyond the drafter. */
  reviewers: { userId: string; name: string; role: string }[];
}

const DAY = "YYYY-MM-DD";

/**
 * Type, code, title, parties, value and dates (ported from CodeCash `UploadDetailsSection`).
 *
 * BTL: the contract template takes the place of the workflow picker (a template sets the type,
 * its milestone workflow and rule set, and is fixed once the draft exists); the code is given on
 * saving; the value is whole VND (`MoneyInput`); the reviewer is optional.
 */
export function UploadDetailsSection({
  form,
  options,
  code,
}: {
  form: TermsFormState;
  options: UploadFormOptions;
  /** The saved draft's code; none until the draft is created. */
  code?: string;
}) {
  const { t } = useTranslation("contracts");
  const { t: tc } = useTranslation("common");
  const { t: td } = useTranslation("domain");
  const {
    value,
    set,
    feedback,
    placeholder,
    titleError,
    setTitleError,
    changeSupplier,
    pickTemplate,
  } = form;
  // Under the schedule picked: its instalments, and the template it came from when it did.
  const workflow = options.workflows.find((row) => row.id === value.workflowId);
  const template = options.templates.find((row) => row.id === value.templateId);
  const schedule = workflow?.stages
    .map(
      (stage) =>
        `${td(`milestoneType.${stage.type}`, { defaultValue: stage.name })} ${Number(stage.paymentPercent)}%`,
    )
    .join(" → ");
  const scheduleNote = options.fromFile
    ? t("draft.terms.workflowFromFile", { count: options.fromFile })
    : workflow && template?.workflowId === workflow.id
      ? t("draft.terms.workflowFromTemplate", {
          template: template.name,
          schedule,
        })
      : schedule;
  const [start, end] = value.period ?? [];
  const setDate = (index: 0 | 1, text: string) => {
    const next = [start, end] as [dayjs.Dayjs, dayjs.Dayjs];
    next[index] = text ? dayjs(text) : (undefined as unknown as dayjs.Dayjs);
    set("period", next);
  };
  return (
    <>
      <Row gutter={16}>
        <Col xs={24} md={12}>
          <Form.Item
            label={t("contractUpload.form.type.label")}
            {...feedback("type")}
            required
          >
            <Select<ContractType>
              placeholder={placeholder("type")}
              value={value.type}
              onChange={(type) => set("type", type)}
              options={options.types}
              data-testid="terms-type"
            />
          </Form.Item>
        </Col>
        <Col xs={24} md={12}>
          <Form.Item
            label={t("draft.terms.workflow")}
            tooltip={t("draft.terms.workflowHint")}
            extra={
              scheduleNote ? (
                <span data-testid="terms-workflow-note">{scheduleNote}</span>
              ) : undefined
            }
            {...feedback("workflowId")}
          >
            <Select<string>
              allowClear
              disabled={!value.type}
              placeholder={t("draft.terms.workflowDefault")}
              value={value.workflowId}
              onChange={(id) => set("workflowId", id)}
              options={options.workflows
                .filter((workflow) => workflow.contractType === value.type)
                .map((workflow) => ({
                  value: workflow.id,
                  label: t("draft.terms.workflowOption", {
                    name: workflow.name,
                    count: workflow.stages.length,
                  }),
                }))}
              data-testid="terms-workflow"
            />
          </Form.Item>
        </Col>
        <Col xs={24} md={12}>
          <Form.Item
            label={t("draft.terms.template")}
            tooltip={t("draft.terms.templateHint")}
            required
            {...feedback("templateId")}
          >
            <Select<string>
              value={value.templateId}
              onChange={pickTemplate}
              options={options.templates.map((item) => ({
                value: item.id,
                label: item.name,
              }))}
              data-testid="terms-template"
            />
          </Form.Item>
        </Col>
        <Col xs={24} md={12}>
          <Form.Item label={t("contractUpload.form.code.label")}>
            <Space.Compact style={{ width: "100%" }}>
              <Input
                value={
                  code
                    ? t("contractUpload.form.code.value", { code })
                    : t("contractUpload.form.code.pending")
                }
                readOnly
              />
            </Space.Compact>
          </Form.Item>
        </Col>
      </Row>
      <Form.Item
        label={t("contractUpload.form.title.label")}
        htmlFor="contract-title"
        required
        {...feedback("title")}
      >
        <Input
          id="contract-title"
          placeholder={placeholder("title")}
          value={value.title}
          maxLength={TITLE_MAX_LENGTH}
          showCount
          aria-invalid={titleError}
          data-testid="terms-title"
          onChange={(event) => {
            set("title", event.target.value);
            setTitleError(false);
          }}
        />
      </Form.Item>
      <Row gutter={16}>
        <Col xs={24} md={12}>
          <Form.Item
            label={t("contractUpload.form.supplier.label")}
            required
            {...feedback("supplierId")}
          >
            {/* Pick by name when companies may be read; otherwise type the supplier's code. */}
            {options.suppliers.length ? (
              <Select
                showSearch
                placeholder={placeholder("supplier")}
                optionFilterProp="label"
                value={value.supplierId || undefined}
                onChange={changeSupplier}
                options={options.suppliers.map((supplier) => ({
                  value: supplier.id,
                  // A stored name may already lead with the code ("S015 · Phú Minh").
                  label: supplier.name.startsWith(supplier.id)
                    ? supplier.name
                    : `${supplier.id} · ${supplier.name}`,
                }))}
                data-testid="terms-supplier"
              />
            ) : (
              <Input
                placeholder={t("draft.terms.supplierPlaceholder")}
                value={value.supplierId ?? ""}
                onChange={(event) => changeSupplier(event.target.value)}
                data-testid="terms-supplier"
              />
            )}
          </Form.Item>
        </Col>
        <Col xs={24} md={12}>
          <Form.Item
            label={t("contractUpload.form.reviewer.label")}
            {...feedback("reviewerId")}
          >
            <Select
              allowClear
              value={value.reviewerId || undefined}
              placeholder={placeholder("reviewer")}
              onChange={(reviewerId) => set("reviewerId", reviewerId)}
              options={options.reviewers.map((reviewer) => ({
                value: reviewer.userId,
                label: t("contractUpload.form.reviewer.option", {
                  role: tc(`roles.${reviewer.role}.name`),
                  organization: reviewer.name,
                }),
              }))}
            />
          </Form.Item>
        </Col>
      </Row>
      <Row gutter={16}>
        <Col xs={24} md={8}>
          <Form.Item
            label={t("contractUpload.form.value.label")}
            tooltip={t("contractUpload.form.value.hint")}
            required
            {...feedback("valueVnd")}
          >
            {/* Whole VND kept as a string (no float), grouped as the user reads it. */}
            <MoneyInput
              id="contract-value"
              placeholder={placeholder("value")}
              value={value.valueVnd}
              aria-label={t("contractUpload.form.value.label")}
              onChange={(next) => set("valueVnd", next)}
              data-testid="terms-value"
            />
          </Form.Item>
        </Col>
        <Col xs={12} md={8}>
          <Form.Item
            label={t("contractUpload.form.start.label")}
            required
            {...feedback("startDate")}
          >
            <Input
              type="date"
              placeholder={placeholder("date")}
              aria-label={t("contractUpload.form.start.label")}
              value={start?.format(DAY) ?? ""}
              onChange={(event) => setDate(0, event.target.value)}
            />
          </Form.Item>
        </Col>
        <Col xs={12} md={8}>
          <Form.Item
            label={t("contractUpload.form.end.label")}
            required
            {...feedback("endDate")}
          >
            <Input
              type="date"
              value={end?.format(DAY) ?? ""}
              min={start?.format(DAY) || undefined}
              placeholder={placeholder("date")}
              aria-label={t("contractUpload.form.end.label")}
              onChange={(event) => setDate(1, event.target.value)}
            />
          </Form.Item>
        </Col>
      </Row>
    </>
  );
}

import "../i18n";
import { useMemo, useState } from "react";
import {
  Alert,
  App as AntApp,
  Button,
  Descriptions,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
  Space,
  Table,
  Tag,
} from "antd";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { usePermission, withPermission } from "@/shared/auth/Can";
import { AppPage } from "@/shared/layout/AppPage";
import { formatDateTime } from "@/shared/lib/format";
import { DecisionTag } from "@/shared/ui/DomainTags";
import { ApiError } from "@scw/api-client";
import { PageState } from "@/shared/ui/PageState";
import { Money } from "@/shared/ui/Money";
import { SideCard, SideSection } from "@/shared/ui/SidePanel";
import { TrackingCode } from "@/shared/ui/TechnicalInfo";
import {
  createRuleSet,
  evaluateMilestone,
  listRuleSets,
  publishRuleSet,
} from "../api";
import type {
  Decision,
  Evaluation,
  EvaluationRequestInput,
  RuleSetDraftInput,
  RuleSetVersion,
} from "../types";

const SAMPLE_DRY_RUN = (ruleSet: RuleSetVersion): EvaluationRequestInput => ({
  schema: "SCW_MILESTONE_FACTS_V1",
  dryRun: true,
  ruleSet: { id: ruleSet.id, version: ruleSet.version },
  contract: {
    id: "CT0005",
    valueVnd: "2250000000",
    signedOn: "2026-06-10",
    autoReleaseAllowed: false,
    buyerId: "B010",
    supplierId: "S024",
  },
  milestone: {
    id: "MS0020",
    sequence: 3,
    type: "FINAL_ACCEPTANCE",
    ruleScope:
      Object.keys(ruleSet.scopes)[0] ?? `${ruleSet.id}:FINAL_ACCEPTANCE`,
    due: "2026-11-02",
    percent: "40.00",
    plannedVnd: "900000000",
    conditionLogic: "ALL",
    requiredEvents: ["ACCEPTANCE", "INVOICE"],
    requiredCondition:
      "EVENT:ACCEPTANCE AND EVENT:INVOICE AND APPROVAL_QUORUM:1 AND NO_OPEN_DISPUTE",
    invoiceRequired: true,
    approvalRequired: true,
    approvalQuorum: 1,
    approvalRoles: ["CONTRACT_OWNER"],
    holdOnOpenDispute: true,
    latePenalty: true,
    graceDays: 5,
    penaltyRatePct: "0.15",
    maxPenaltyPct: "8.00",
  },
  events: [],
  referencedEvents: [],
  parties: [],
  voidedEventIds: [],
});

function RuleSetsPage() {
  const { t } = useTranslation("milestones");
  const { message } = AntApp.useApp();
  const describeError = (err: unknown) =>
    err instanceof ApiError
      ? t(`decisionConsole.errors.${err.code}`, { defaultValue: err.message })
      : err instanceof Error
        ? err.message
        : String(err);
  const queryClient = useQueryClient();
  const canManage = usePermission("engine:datasets");
  const canEvaluate = usePermission("engine:evaluate");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "PUBLISHED" | "DRAFT"
  >("ALL");
  const [selected, setSelected] = useState<RuleSetVersion | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [publishTarget, setPublishTarget] = useState<RuleSetVersion | null>(
    null,
  );
  const [dryRunTarget, setDryRunTarget] = useState<RuleSetVersion | null>(null);
  const [dryRunJson, setDryRunJson] = useState("");
  const [dryRunParseError, setDryRunParseError] = useState<string | null>(null);
  const [dryRunResult, setDryRunResult] = useState<Evaluation | null>(null);
  const [form] = Form.useForm();

  const ruleSetsQuery = useQuery({
    queryKey: ["decision-rule-sets"],
    queryFn: ({ signal }) => listRuleSets(signal),
    retry: false,
  });

  const createMutation = useMutation({
    mutationFn: (input: RuleSetDraftInput) => createRuleSet(input),
    onSuccess: async (created) => {
      message?.success?.(t("ruleSets.createModal.success"));
      setCreateOpen(false);
      setSelected(created);
      await queryClient.invalidateQueries({ queryKey: ["decision-rule-sets"] });
    },
  });

  const publishMutation = useMutation({
    mutationFn: ({ id, version }: { id: string; version: string }) =>
      publishRuleSet(id, version),
    onSuccess: async (published) => {
      message?.success?.(t("ruleSets.publishModal.success"));
      setPublishTarget(null);
      setSelected(published);
      await queryClient.invalidateQueries({ queryKey: ["decision-rule-sets"] });
    },
  });

  const dryRunMutation = useMutation({
    mutationFn: (payload: EvaluationRequestInput) =>
      evaluateMilestone({ ...payload, dryRun: true }),
    onSuccess: (result) => {
      setDryRunResult(result);
    },
  });

  const filtered = useMemo(() => {
    const rows = ruleSetsQuery.data ?? [];
    const needle = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (statusFilter !== "ALL" && row.status !== statusFilter) return false;
      if (!needle) return true;
      return (
        row.id.toLowerCase().includes(needle) ||
        row.version.toLowerCase().includes(needle)
      );
    });
  }, [ruleSetsQuery.data, search, statusFilter]);

  const active = selected ?? filtered[0] ?? null;

  const openCreateFrom = (base?: RuleSetVersion) => {
    const firstScopeEntry = base ? Object.entries(base.scopes)[0] : undefined;
    const firstRule = firstScopeEntry?.[1].rules[0];
    form.setFieldsValue({
      id: base?.id ?? "R_CUSTOM_STD",
      version: base ? `${base.version}-draft` : "1",
      scopeKey: firstScopeEntry?.[0] ?? "R_CUSTOM_STD:DELIVERY",
      milestoneType: firstScopeEntry?.[1].milestoneType ?? "DELIVERY",
      ruleId: firstRule?.rule_id ?? "R1",
      priority: Number(firstRule?.priority ?? 10),
      conditionExpression:
        firstRule?.condition_expression ??
        "all_required_conditions_met == True",
      decision: firstRule?.decision ?? "RELEASE",
      reasonCode: firstRule?.reason_code ?? "ALL_CONDITIONS_MET",
      penaltyAmountFormula: firstRule?.penalty_amount_formula ?? "0",
      payableAmountFormula: firstRule?.payable_amount_formula ?? "planned_vnd",
    });
    createMutation.reset();
    setCreateOpen(true);
  };

  const openDryRun = (row: RuleSetVersion) => {
    setDryRunTarget(row);
    setDryRunJson(JSON.stringify(SAMPLE_DRY_RUN(row), null, 2));
    setDryRunParseError(null);
    setDryRunResult(null);
    dryRunMutation.reset();
  };

  const submitDraft = async () => {
    const values = await form.validateFields();
    const payload: RuleSetDraftInput = {
      id: values.id.trim(),
      version: values.version.trim(),
      scopes: {
        [values.scopeKey.trim()]: {
          milestoneType: values.milestoneType.trim(),
          rules: [
            {
              ruleId: values.ruleId.trim(),
              priority: Number(values.priority),
              conditionExpression: values.conditionExpression.trim(),
              decision: values.decision as Decision,
              reasonCode: values.reasonCode.trim(),
              penaltyAmountFormula: values.penaltyAmountFormula.trim(),
              payableAmountFormula: values.payableAmountFormula.trim(),
            },
          ],
        },
      },
    };
    createMutation.mutate(payload);
  };

  const runDryTest = () => {
    try {
      const parsed = JSON.parse(dryRunJson) as EvaluationRequestInput;
      setDryRunParseError(null);
      dryRunMutation.mutate({ ...parsed, dryRun: true });
    } catch {
      setDryRunParseError(t("ruleSets.dryRunModal.invalidJson"));
    }
  };

  return (
    <AppPage active="decisions" breadcrumb={[{ label: t("ruleSets.title") }]}>
      {ruleSetsQuery.isLoading ? (
        <PageState kind="loading" />
      ) : ruleSetsQuery.isError ? (
        <Alert
          type="error"
          showIcon
          data-testid="rule-sets-load-error"
          title={describeError(ruleSetsQuery.error)}
          action={
            <Button size="small" onClick={() => void ruleSetsQuery.refetch()}>
              {t("decisionConsole.searchAction")}
            </Button>
          }
        />
      ) : (
        <Space direction="vertical" size={16} style={{ width: "100%" }}>
          <SideCard>
            <SideSection
              title={t("ruleSets.listTitle", { count: filtered.length })}
              extra={
                canManage ? (
                  <Button
                    type="primary"
                    onClick={() => openCreateFrom()}
                    data-testid="create-rule-set-draft"
                  >
                    {t("ruleSets.createDraft")}
                  </Button>
                ) : null
              }
            >
              <Space direction="vertical" size={12} style={{ width: "100%" }}>
                <Space wrap style={{ width: "100%" }}>
                  <Input
                    allowClear
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={t("ruleSets.searchPlaceholder")}
                    style={{ width: "min(280px, 100%)" }}
                    data-testid="rule-sets-search"
                  />
                  <Select<"ALL" | "PUBLISHED" | "DRAFT">
                    value={statusFilter}
                    onChange={setStatusFilter}
                    style={{ width: 200 }}
                    data-testid="rule-sets-status-filter"
                    options={[
                      { value: "ALL", label: t("ruleSets.allStatuses") },
                      {
                        value: "PUBLISHED",
                        label: t("ruleSets.status.PUBLISHED"),
                      },
                      { value: "DRAFT", label: t("ruleSets.status.DRAFT") },
                    ]}
                  />
                </Space>

                <div style={{ overflowX: "auto" }}>
                  <Table
                    size="small"
                    rowKey={(row) => `${row.id}:${row.version}`}
                    dataSource={filtered}
                    locale={{ emptyText: t("ruleSets.empty") }}
                    data-testid="rule-sets-table"
                    pagination={{ pageSize: 10, showSizeChanger: false }}
                    columns={[
                      {
                        title: t("ruleSets.fields.id"),
                        dataIndex: "id",
                        render: (id: string) => <TrackingCode code={id} />,
                      },
                      {
                        title: t("ruleSets.fields.version"),
                        dataIndex: "version",
                      },
                      {
                        title: t("ruleSets.fields.status"),
                        dataIndex: "status",
                        render: (status: RuleSetVersion["status"]) => (
                          <Tag
                            color={status === "PUBLISHED" ? "green" : "gold"}
                          >
                            {t(`ruleSets.status.${status}`)}
                          </Tag>
                        ),
                      },
                      {
                        title: t("ruleSets.fields.createdAt"),
                        dataIndex: "createdAt",
                        render: (v: string) => formatDateTime(v),
                      },
                      {
                        title: "",
                        render: (_, row) => (
                          <Space wrap size={4}>
                            <Button
                              size="small"
                              onClick={() => setSelected(row)}
                              data-testid={`inspect-rule-set-${row.id}-${row.version}`}
                            >
                              {t("decisionConsole.openDetail")}
                            </Button>
                            {canEvaluate ? (
                              <Button
                                size="small"
                                onClick={() => openDryRun(row)}
                                data-testid={`dry-run-rule-set-${row.id}-${row.version}`}
                              >
                                {t("ruleSets.testDryRun")}
                              </Button>
                            ) : null}
                            {canManage && row.status === "DRAFT" ? (
                              <Button
                                size="small"
                                type="primary"
                                onClick={() => {
                                  publishMutation.reset();
                                  setPublishTarget(row);
                                }}
                                data-testid={`publish-rule-set-${row.id}-${row.version}`}
                              >
                                {t("ruleSets.publishAction")}
                              </Button>
                            ) : null}
                          </Space>
                        ),
                      },
                    ]}
                  />
                </div>
              </Space>
            </SideSection>
          </SideCard>

          {active ? (
            <SideCard>
              <SideSection
                title={`${active.id} · v${active.version}`}
                extra={
                  <Space wrap>
                    <Tag
                      color={active.status === "PUBLISHED" ? "green" : "gold"}
                    >
                      {t(`ruleSets.status.${active.status}`)}
                    </Tag>
                    {canManage ? (
                      <Button
                        size="small"
                        onClick={() => openCreateFrom(active)}
                        data-testid="clone-rule-set-draft"
                      >
                        {t("ruleSets.cloneAsDraft")}
                      </Button>
                    ) : null}
                  </Space>
                }
              >
                <Space direction="vertical" size={12} style={{ width: "100%" }}>
                  {active.status === "PUBLISHED" ? (
                    <Alert
                      type="info"
                      showIcon
                      title={t("ruleSets.immutableNotice")}
                      data-testid="rule-set-immutable-notice"
                    />
                  ) : null}

                  <Descriptions
                    size="small"
                    bordered
                    column={{ xs: 1, sm: 2 }}
                    data-testid="rule-set-detail"
                  >
                    <Descriptions.Item label={t("ruleSets.fields.id")}>
                      <TrackingCode code={active.id} />
                    </Descriptions.Item>
                    <Descriptions.Item label={t("ruleSets.fields.version")}>
                      {active.version}
                    </Descriptions.Item>
                    <Descriptions.Item label={t("ruleSets.fields.sha256")}>
                      <span style={{ wordBreak: "break-all" }}>
                        <TrackingCode code={active.sha256} />
                      </span>
                    </Descriptions.Item>
                    <Descriptions.Item label={t("ruleSets.fields.publishedAt")}>
                      {active.publishedAt
                        ? formatDateTime(active.publishedAt)
                        : "—"}
                    </Descriptions.Item>
                  </Descriptions>

                  {Object.entries(active.scopes).map(([scopeKey, scope]) => (
                    <SideSection
                      key={scopeKey}
                      title={`${scopeKey} (${scope.milestoneType})`}
                    >
                      <div style={{ overflowX: "auto" }}>
                        <Table
                          size="small"
                          rowKey="rule_id"
                          pagination={false}
                          dataSource={scope.rules}
                          columns={[
                            {
                              title: t("ruleSets.fields.ruleId"),
                              dataIndex: "rule_id",
                              render: (id: string) => (
                                <TrackingCode code={id} />
                              ),
                            },
                            {
                              title: t("ruleSets.fields.priority"),
                              dataIndex: "priority",
                            },
                            {
                              title: t("ruleSets.fields.condition"),
                              dataIndex: "condition_expression",
                            },
                            {
                              title: t("ruleSets.fields.decision"),
                              dataIndex: "decision",
                              render: (d: Decision) => (
                                <DecisionTag decision={d} />
                              ),
                            },
                            {
                              title: t("ruleSets.fields.reasonCode"),
                              dataIndex: "reason_code",
                            },
                            {
                              title: t("ruleSets.fields.penaltyFormula"),
                              dataIndex: "penalty_amount_formula",
                            },
                            {
                              title: t("ruleSets.fields.payableFormula"),
                              dataIndex: "payable_amount_formula",
                            },
                          ]}
                        />
                      </div>
                    </SideSection>
                  ))}
                </Space>
              </SideSection>
            </SideCard>
          ) : null}
        </Space>
      )}

      {createOpen ? (
        <Modal
          open
          title={t("ruleSets.createModal.title")}
          okText={t("ruleSets.createModal.submit")}
          cancelText={t("ruleSets.createModal.cancel")}
          confirmLoading={createMutation.isPending}
          onOk={() => void submitDraft()}
          onCancel={() => setCreateOpen(false)}
        >
          <Space direction="vertical" size={12} style={{ width: "100%" }}>
            {createMutation.isError ? (
              <Alert
                type="error"
                showIcon
                data-testid="create-rule-set-error"
                title={describeError(createMutation.error)}
              />
            ) : null}
            <Form form={form} layout="vertical">
              <Form.Item
                name="id"
                label={t("ruleSets.fields.id")}
                rules={[{ required: true }]}
              >
                <Input />
              </Form.Item>
              <Form.Item
                name="version"
                label={t("ruleSets.fields.version")}
                rules={[{ required: true }]}
              >
                <Input />
              </Form.Item>
              <Form.Item
                name="scopeKey"
                label={t("ruleSets.createModal.scopeKey")}
                rules={[{ required: true }]}
              >
                <Input />
              </Form.Item>
              <Form.Item
                name="milestoneType"
                label={t("ruleSets.fields.milestoneType")}
                rules={[{ required: true }]}
              >
                <Input />
              </Form.Item>
              <Form.Item
                name="ruleId"
                label={t("ruleSets.fields.ruleId")}
                rules={[{ required: true }]}
              >
                <Input />
              </Form.Item>
              <Form.Item
                name="priority"
                label={t("ruleSets.fields.priority")}
                rules={[{ required: true }]}
              >
                <InputNumber min={1} max={1000000} style={{ width: "100%" }} />
              </Form.Item>
              <Form.Item
                name="conditionExpression"
                label={t("ruleSets.fields.condition")}
                rules={[{ required: true }]}
              >
                <Input />
              </Form.Item>
              <Form.Item
                name="decision"
                label={t("ruleSets.fields.decision")}
                rules={[{ required: true }]}
              >
                <Select
                  options={[
                    { value: "RELEASE", label: "RELEASE" },
                    { value: "PENALTY", label: "PENALTY" },
                    { value: "HOLD", label: "HOLD" },
                    { value: "REJECT", label: "REJECT" },
                  ]}
                />
              </Form.Item>
              <Form.Item
                name="reasonCode"
                label={t("ruleSets.fields.reasonCode")}
                rules={[{ required: true }]}
              >
                <Input />
              </Form.Item>
              <Form.Item
                name="penaltyAmountFormula"
                label={t("ruleSets.fields.penaltyFormula")}
                rules={[{ required: true }]}
              >
                <Input />
              </Form.Item>
              <Form.Item
                name="payableAmountFormula"
                label={t("ruleSets.fields.payableFormula")}
                rules={[{ required: true }]}
              >
                <Input />
              </Form.Item>
            </Form>
          </Space>
        </Modal>
      ) : null}

      {publishTarget ? (
        <Modal
          open
          title={t("ruleSets.publishModal.title")}
          okText={t("ruleSets.publishModal.submit")}
          cancelText={t("ruleSets.publishModal.cancel")}
          confirmLoading={publishMutation.isPending}
          onOk={() =>
            publishTarget &&
            publishMutation.mutate({
              id: publishTarget.id,
              version: publishTarget.version,
            })
          }
          onCancel={() => setPublishTarget(null)}
        >
          <Space direction="vertical" size={12} style={{ width: "100%" }}>
            {publishMutation.isError ? (
              <Alert
                type="error"
                showIcon
                data-testid="publish-rule-set-error"
                title={describeError(publishMutation.error)}
              />
            ) : null}
            {publishTarget
              ? t("ruleSets.publishModal.body", {
                  id: publishTarget.id,
                  version: publishTarget.version,
                })
              : null}
          </Space>
        </Modal>
      ) : null}

      {dryRunTarget ? (
        <Modal
          open
          title={t("ruleSets.dryRunModal.title")}
          okText={t("ruleSets.dryRunModal.run")}
          cancelText={t("ruleSets.createModal.cancel")}
          confirmLoading={dryRunMutation.isPending}
          onOk={runDryTest}
          onCancel={() => setDryRunTarget(null)}
          width={720}
        >
          <Space direction="vertical" size={12} style={{ width: "100%" }}>
            <Alert
              type="info"
              showIcon
              title={t("ruleSets.dryRunModal.notice")}
            />
            {dryRunParseError ? (
              <Alert type="error" showIcon title={dryRunParseError} />
            ) : null}
            {dryRunMutation.isError ? (
              <Alert
                type="error"
                showIcon
                title={describeError(dryRunMutation.error)}
              />
            ) : null}
            <Input.TextArea
              rows={10}
              value={dryRunJson}
              onChange={(e) => setDryRunJson(e.target.value)}
              data-testid="dry-run-payload-input"
            />
            {dryRunResult ? (
              <SideSection title={t("ruleSets.dryRunModal.resultTitle")}>
                <Space direction="vertical" size={8} style={{ width: "100%" }}>
                  <Space wrap>
                    <DecisionTag decision={dryRunResult.decision} />
                    <Money
                      value={dryRunResult.amounts.payableVnd}
                      context="full"
                    />
                    <TrackingCode code={dryRunResult.reasonCode} />
                  </Space>
                  <div data-testid="dry-run-result-hashes">
                    <TrackingCode
                      code={dryRunResult.reproducibility.decisionSha256}
                    />
                  </div>
                </Space>
              </SideSection>
            ) : null}
          </Space>
        </Modal>
      ) : null}
    </AppPage>
  );
}

export default withPermission(RuleSetsPage, "engine:read");

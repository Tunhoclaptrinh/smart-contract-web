import "../i18n";
import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Button,
  Descriptions,
  Input,
  Radio,
  Select,
  Space,
  Table,
  Tag,
} from "antd";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "react-router-dom";
import { withPermission } from "@/shared/auth/Can";
import { AppPage } from "@/shared/layout/AppPage";
import { formatDateTime } from "@/shared/lib/format";
import { DecisionTag, MilestoneStatusTag } from "@/shared/ui/DomainTags";
import { ApiError } from "@scw/api-client";
import { PageState } from "@/shared/ui/PageState";
import { Money } from "@/shared/ui/Money";
import { KeyFigures, SideCard, SideSection } from "@/shared/ui/SidePanel";
import { TrackingCode } from "@/shared/ui/TechnicalInfo";
import {
  getEvaluationById,
  getEvaluationTrace,
  getLatestDecision,
  getLatestDecisionTrace,
  listRuleSets,
} from "../api";
import { rulesFor } from "../lib/decision";
import { outcomeColor } from "../components/RulesPanel";
import { VariablesPanel } from "../components/VariablesPanel";
import type { Decision, Evaluation, EvaluationTrace } from "../types";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const PAGE_SIZE = 10;

function DecisionEvaluationsPage() {
  const { t } = useTranslation("milestones");
  const { t: td } = useTranslation("domain");
  const params = useParams();
  const navigate = useNavigate();

  const routeEvaluationId = params.evaluationId?.trim() || "";
  const [mode, setMode] = useState<"evaluation" | "milestone">(
    routeEvaluationId ? "evaluation" : "evaluation",
  );
  const [queryInput, setQueryInput] = useState(routeEvaluationId);
  const [activeLookup, setActiveLookup] = useState<{
    mode: "evaluation" | "milestone";
    id: string;
  } | null>(
    routeEvaluationId ? { mode: "evaluation", id: routeEvaluationId } : null,
  );
  const [inputError, setInputError] = useState<string | null>(null);

  const [sessionItems, setSessionItems] = useState<Evaluation[]>([]);
  const [sessionSearch, setSessionSearch] = useState("");
  const [decisionFilter, setDecisionFilter] = useState<Decision | "ALL">("ALL");
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (routeEvaluationId) {
      setMode("evaluation");
      setQueryInput(routeEvaluationId);
      setActiveLookup({ mode: "evaluation", id: routeEvaluationId });
      setInputError(null);
    }
  }, [routeEvaluationId]);

  const evalQuery = useQuery({
    queryKey: [
      "decision-console",
      "lookup",
      activeLookup?.mode,
      activeLookup?.id,
    ],
    enabled: !!activeLookup,
    retry: false,
    queryFn: ({ signal }) => {
      if (!activeLookup) throw new Error("No lookup target");
      return activeLookup.mode === "evaluation"
        ? getEvaluationById(activeLookup.id, signal)
        : getLatestDecision(activeLookup.id, signal);
    },
  });

  const evaluation = evalQuery.data;

  const traceQuery = useQuery({
    queryKey: [
      "decision-console",
      "trace",
      activeLookup?.mode,
      activeLookup?.id,
      evaluation?.evaluationId,
    ],
    enabled: !!activeLookup && !!evaluation,
    retry: false,
    queryFn: ({ signal }) => {
      if (!activeLookup) throw new Error("No lookup target");
      return activeLookup.mode === "evaluation"
        ? getEvaluationTrace(activeLookup.id, signal)
        : getLatestDecisionTrace(activeLookup.id, signal);
    },
  });

  const ruleSetsQuery = useQuery({
    queryKey: ["decision-rule-sets"],
    queryFn: ({ signal }) => listRuleSets(signal),
    enabled: !!evaluation,
    retry: false,
    staleTime: 30_000,
  });

  useEffect(() => {
    if (!evaluation) return;
    setSessionItems((prev) => {
      const key =
        evaluation.evaluationId ??
        `${evaluation.milestoneId}:${evaluation.evaluatedAt}`;
      if (
        prev.some(
          (item) =>
            (item.evaluationId ?? `${item.milestoneId}:${item.evaluatedAt}`) ===
            key,
        )
      ) {
        return prev;
      }
      return [evaluation, ...prev];
    });
  }, [evaluation]);

  const handleLookup = () => {
    const trimmed = queryInput.trim();
    if (!trimmed) return;
    if (mode === "evaluation" && !UUID_RE.test(trimmed)) {
      setInputError(t("decisionConsole.invalidUuid"));
      return;
    }
    setInputError(null);
    if (mode === "evaluation") {
      navigate(`/decisions/evaluations/${encodeURIComponent(trimmed)}`);
    } else {
      setActiveLookup({ mode: "milestone", id: trimmed });
    }
  };

  const filteredSession = useMemo(() => {
    const needle = sessionSearch.trim().toLowerCase();
    return sessionItems.filter((item) => {
      if (decisionFilter !== "ALL" && item.decision !== decisionFilter) {
        return false;
      }
      if (!needle) return true;
      return (
        (item.evaluationId ?? "").toLowerCase().includes(needle) ||
        item.contractId.toLowerCase().includes(needle) ||
        item.milestoneId.toLowerCase().includes(needle)
      );
    });
  }, [sessionItems, sessionSearch, decisionFilter]);

  const pagedSession = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filteredSession.slice(start, start + PAGE_SIZE);
  }, [filteredSession, page]);

  const ruleDefinitions = useMemo(
    () =>
      evaluation && ruleSetsQuery.data
        ? rulesFor(evaluation, ruleSetsQuery.data)
        : [],
    [evaluation, ruleSetsQuery.data],
  );

  const trace: EvaluationTrace | undefined =
    traceQuery.data ?? evaluation?.trace;

  const traceRows = useMemo(() => {
    if (!trace) return [];
    return trace.rules.map((row) => {
      const def = ruleDefinitions.find((item) => item.rule_id === row.ruleId);
      return {
        key: row.ruleId,
        ruleId: row.ruleId,
        outcome: row.outcome,
        priority: def?.priority ?? "—",
        condition: def?.condition_expression ?? "—",
        expectedDecision: def?.decision,
        reasonCode: def?.reason_code ?? "—",
      };
    });
  }, [trace, ruleDefinitions]);

  return (
    <AppPage
      active="decisions"
      breadcrumb={[{ label: t("decisionConsole.title") }]}
    >
      <Space direction="vertical" size={16} style={{ width: "100%" }}>
        <SideCard>
          <SideSection title={t("decisionConsole.lookupTitle")}>
            <Space direction="vertical" size={12} style={{ width: "100%" }}>
              <Radio.Group
                value={mode}
                onChange={(e) => {
                  setMode(e.target.value);
                  setInputError(null);
                }}
                data-testid="lookup-mode-group"
              >
                <Radio value="evaluation">
                  {t("decisionConsole.modeEvaluation")}
                </Radio>
                <Radio value="milestone">
                  {t("decisionConsole.modeMilestone")}
                </Radio>
              </Radio.Group>
              <Space wrap style={{ width: "100%" }}>
                <Input
                  value={queryInput}
                  onChange={(e) => {
                    setQueryInput(e.target.value);
                    setInputError(null);
                  }}
                  onPressEnter={handleLookup}
                  placeholder={
                    mode === "evaluation"
                      ? t("decisionConsole.evaluationIdPlaceholder")
                      : t("decisionConsole.milestoneIdPlaceholder")
                  }
                  style={{ width: "min(360px, 100%)" }}
                  data-testid="decision-lookup-input"
                />
                <Button
                  type="primary"
                  onClick={handleLookup}
                  data-testid="decision-lookup-submit"
                >
                  {t("decisionConsole.searchAction")}
                </Button>
              </Space>
              {inputError ? (
                <Alert
                  type="warning"
                  showIcon
                  title={inputError}
                  data-testid="decision-lookup-validation-error"
                />
              ) : null}
            </Space>
          </SideSection>
        </SideCard>

        {evalQuery.isLoading ? <PageState kind="loading" /> : null}

        {evalQuery.isError ? (
          <Alert
            type="error"
            showIcon
            data-testid="decision-lookup-error"
            title={
              evalQuery.error instanceof ApiError
                ? t(`decisionConsole.errors.${evalQuery.error.code}`, {
                    defaultValue: evalQuery.error.message,
                  })
                : evalQuery.error instanceof Error
                  ? evalQuery.error.message
                  : String(evalQuery.error)
            }
            action={
              <Button size="small" onClick={() => void evalQuery.refetch()}>
                {t("decisionConsole.searchAction")}
              </Button>
            }
          />
        ) : null}

        {evaluation ? (
          <SideCard>
            <SideSection
              title={t("decisionConsole.detailTitle")}
              extra={
                <Space wrap>
                  <DecisionTag decision={evaluation.decision} />
                  <MilestoneStatusTag status={evaluation.milestoneStatus} />
                </Space>
              }
            >
              <Space direction="vertical" size={16} style={{ width: "100%" }}>
                {evaluation.evaluationId ? (
                  <Alert
                    type="info"
                    showIcon
                    title={t("decisionConsole.pinningNotice", {
                      id: evaluation.evaluationId,
                    })}
                    data-testid="evaluation-pinning-notice"
                  />
                ) : null}

                {evaluation.legalWarning ? (
                  <Alert
                    type="warning"
                    showIcon
                    title={t("liveDecision.legalWarning")}
                  />
                ) : null}

                <KeyFigures
                  items={[
                    {
                      key: "planned",
                      label: t("decisionLite.figures.planned"),
                      unit: t("restore.currency"),
                      value: (
                        <Money
                          value={evaluation.amounts.plannedVnd}
                          context="full"
                        />
                      ),
                    },
                    {
                      key: "penalty",
                      label: t("decisionLite.figures.penalty"),
                      unit: t("restore.currency"),
                      value: (
                        <Money
                          value={evaluation.amounts.penaltyVnd}
                          context="full"
                        />
                      ),
                    },
                    {
                      key: "payable",
                      label: t("decisionLite.figures.payable"),
                      unit: t("restore.currency"),
                      value: (
                        <Money
                          value={evaluation.amounts.payableVnd}
                          context="full"
                        />
                      ),
                      tone: "success",
                    },
                  ]}
                />

                <Descriptions
                  size="small"
                  bordered
                  column={{ xs: 1, sm: 2 }}
                  data-testid="evaluation-detail-descriptions"
                >
                  <Descriptions.Item label={t("decisionConsole.evaluationId")}>
                    <span style={{ wordBreak: "break-all" }}>
                      <TrackingCode
                        code={
                          evaluation.evaluationId ??
                          t("liveDecision.missingValue")
                        }
                      />
                    </span>
                  </Descriptions.Item>
                  <Descriptions.Item label={t("decisionConsole.evaluatedAt")}>
                    {formatDateTime(evaluation.evaluatedAt)}
                  </Descriptions.Item>
                  <Descriptions.Item label={t("decisionConsole.contractId")}>
                    <TrackingCode code={evaluation.contractId} />
                  </Descriptions.Item>
                  <Descriptions.Item label={t("decisionConsole.milestoneId")}>
                    <TrackingCode code={evaluation.milestoneId} />
                  </Descriptions.Item>
                  <Descriptions.Item label={t("decisionConsole.ruleSet")}>
                    <TrackingCode
                      code={`${evaluation.reproducibility.ruleSet.id} v${evaluation.reproducibility.ruleSet.version}`}
                    />
                  </Descriptions.Item>
                  <Descriptions.Item label={t("decisionConsole.selection")}>
                    <Space wrap>
                      <Tag>{evaluation.selection}</Tag>
                      <span>
                        {td(`reason.${evaluation.reasonCode}`, {
                          defaultValue: evaluation.reasonCode,
                        })}
                      </span>
                    </Space>
                  </Descriptions.Item>
                  <Descriptions.Item label={t("decisionConsole.factsSha256")}>
                    <span
                      style={{ wordBreak: "break-all" }}
                      data-testid="evaluation-facts-sha256"
                    >
                      <TrackingCode
                        code={evaluation.reproducibility.factsSha256}
                      />
                    </span>
                  </Descriptions.Item>
                  <Descriptions.Item
                    label={t("decisionConsole.decisionSha256")}
                  >
                    <span
                      style={{ wordBreak: "break-all" }}
                      data-testid="evaluation-decision-sha256"
                    >
                      <TrackingCode
                        code={evaluation.reproducibility.decisionSha256}
                      />
                    </span>
                  </Descriptions.Item>
                </Descriptions>

                <Descriptions
                  title={t("decisionConsole.factsTitle")}
                  size="small"
                  bordered
                  column={{ xs: 1, sm: 2 }}
                  data-testid="evaluation-facts-descriptions"
                >
                  <Descriptions.Item
                    label={t("decisionConsole.requiredEvents")}
                  >
                    {evaluation.facts.validRequiredEventCount ?? 0} /{" "}
                    {evaluation.facts.requiredEventCount ?? 0}
                  </Descriptions.Item>
                  <Descriptions.Item label={t("decisionConsole.daysLate")}>
                    {evaluation.facts.daysLate ?? 0}
                  </Descriptions.Item>
                  <Descriptions.Item label={t("decisionConsole.openDispute")}>
                    {evaluation.facts.openDispute ? "YES" : "NO"}
                  </Descriptions.Item>
                  <Descriptions.Item label={t("decisionConsole.conditionsMet")}>
                    {evaluation.facts.conditionsMet?.length
                      ? evaluation.facts.conditionsMet.join(", ")
                      : "—"}
                  </Descriptions.Item>
                  <Descriptions.Item
                    label={t("decisionConsole.missingConditions")}
                  >
                    {evaluation.facts.missingConditions?.length
                      ? evaluation.facts.missingConditions.join(", ")
                      : "—"}
                  </Descriptions.Item>
                  <Descriptions.Item
                    label={t("decisionConsole.missingEvidence")}
                  >
                    {evaluation.facts.missing?.length
                      ? evaluation.facts.missing.join(", ")
                      : "—"}
                  </Descriptions.Item>
                </Descriptions>

                <SideSection title={t("decisionConsole.traceTitle")}>
                  {traceQuery.isError ? (
                    <Alert
                      type="warning"
                      showIcon
                      title={t("decisionConsole.traceMissing")}
                      data-testid="evaluation-trace-missing"
                    />
                  ) : trace ? (
                    <Space
                      direction="vertical"
                      size={12}
                      style={{ width: "100%" }}
                    >
                      <div style={{ overflowX: "auto" }}>
                        <Table
                          size="small"
                          pagination={false}
                          dataSource={traceRows}
                          data-testid="evaluation-trace-table"
                          columns={[
                            {
                              title: t("decisionConsole.columns.ruleId"),
                              dataIndex: "ruleId",
                              render: (v: string) => <TrackingCode code={v} />,
                            },
                            {
                              title: t("decisionConsole.columns.priority"),
                              dataIndex: "priority",
                            },
                            {
                              title: t("decisionConsole.columns.condition"),
                              dataIndex: "condition",
                            },
                            {
                              title: t(
                                "decisionConsole.columns.expectedDecision",
                              ),
                              dataIndex: "expectedDecision",
                              render: (d?: Decision) =>
                                d ? <DecisionTag decision={d} /> : "—",
                            },
                            {
                              title: t("decisionConsole.columns.reasonCode"),
                              dataIndex: "reasonCode",
                            },
                            {
                              title: t("decisionConsole.columns.outcome"),
                              dataIndex: "outcome",
                              render: (outcome: keyof typeof outcomeColor) => (
                                <Tag color={outcomeColor[outcome] ?? "default"}>
                                  {td(`ruleOutcome.${outcome}`, {
                                    defaultValue: outcome,
                                  })}
                                </Tag>
                              ),
                            },
                          ]}
                        />
                      </div>
                      {trace.penalty?.exact ? (
                        <div data-testid="evaluation-trace-penalty-exact">
                          <strong>{t("decisionConsole.penaltyExact")}: </strong>
                          <TrackingCode code={trace.penalty.exact} />
                        </div>
                      ) : null}
                      <VariablesPanel values={trace.variables} />
                    </Space>
                  ) : (
                    <Alert
                      type="info"
                      showIcon
                      title={t("decisionConsole.traceMissing")}
                      data-testid="evaluation-trace-missing"
                    />
                  )}
                </SideSection>

                <Space wrap>
                  <Link to="/approvals" data-testid="link-to-approvals">
                    <Button>{t("decisionConsole.openPayment")}</Button>
                  </Link>
                </Space>
              </Space>
            </SideSection>
          </SideCard>
        ) : null}

        <SideCard>
          <SideSection
            title={t("decisionConsole.sessionListTitle", {
              count: filteredSession.length,
            })}
          >
            <Space direction="vertical" size={12} style={{ width: "100%" }}>
              <Alert
                type="info"
                showIcon
                title={t("decisionConsole.backendListNotice")}
                data-testid="backend-list-notice"
              />
              <Space wrap style={{ width: "100%" }}>
                <Input
                  allowClear
                  value={sessionSearch}
                  onChange={(e) => {
                    setSessionSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder={t("decisionConsole.sessionSearchPlaceholder")}
                  style={{ width: "min(280px, 100%)" }}
                  data-testid="session-eval-search"
                />
                <Select<Decision | "ALL">
                  value={decisionFilter}
                  onChange={(val) => {
                    setDecisionFilter(val);
                    setPage(1);
                  }}
                  style={{ width: 180 }}
                  data-testid="session-eval-decision-filter"
                  options={[
                    { value: "ALL", label: t("decisionConsole.allDecisions") },
                    { value: "RELEASE", label: td("decision.RELEASE") },
                    { value: "PENALTY", label: td("decision.PENALTY") },
                    { value: "HOLD", label: td("decision.HOLD") },
                    { value: "REJECT", label: td("decision.REJECT") },
                  ]}
                />
              </Space>

              <div style={{ overflowX: "auto" }}>
                <Table
                  size="small"
                  rowKey={(row) =>
                    row.evaluationId ?? `${row.milestoneId}:${row.evaluatedAt}`
                  }
                  dataSource={pagedSession}
                  locale={{ emptyText: t("decisionConsole.emptySession") }}
                  data-testid="session-evaluations-table"
                  pagination={
                    filteredSession.length > PAGE_SIZE
                      ? {
                          current: page,
                          pageSize: PAGE_SIZE,
                          total: filteredSession.length,
                          onChange: setPage,
                          showSizeChanger: false,
                        }
                      : false
                  }
                  columns={[
                    {
                      title: t("decisionConsole.columns.evaluationId"),
                      dataIndex: "evaluationId",
                      render: (id?: string) =>
                        id ? <TrackingCode code={id} /> : "—",
                    },
                    {
                      title: t("decisionConsole.columns.contractMilestone"),
                      render: (_, row) =>
                        `${row.contractId} / ${row.milestoneId}`,
                    },
                    {
                      title: t("decisionConsole.columns.decision"),
                      dataIndex: "decision",
                      render: (d: Decision) => <DecisionTag decision={d} />,
                    },
                    {
                      title: t("decisionConsole.columns.payable"),
                      render: (_, row) => (
                        <Money value={row.amounts.payableVnd} context="full" />
                      ),
                    },
                    {
                      title: t("decisionConsole.columns.evaluatedAt"),
                      dataIndex: "evaluatedAt",
                      render: (at: string) => formatDateTime(at),
                    },
                    {
                      title: "",
                      render: (_, row) =>
                        row.evaluationId ? (
                          <Link
                            to={`/decisions/evaluations/${encodeURIComponent(row.evaluationId)}`}
                          >
                            {t("decisionConsole.openDetail")}
                          </Link>
                        ) : null,
                    },
                  ]}
                />
              </div>
            </Space>
          </SideSection>
        </SideCard>
      </Space>
    </AppPage>
  );
}

export default withPermission(DecisionEvaluationsPage, "engine:read");

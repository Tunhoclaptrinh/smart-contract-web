import { createContext, useContext, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import dayjs from "dayjs";
import {
  Alert,
  Card,
  Col,
  DatePicker,
  Input,
  Row,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Typography,
} from "antd";
import { addVnd, compareVnd } from "@scw/contracts";
import { formatDecimalString } from "@/shared/lib/format";
import { Money } from "@/shared/ui/Money";
import { useErrorText } from "../lib/errorText";
import { splitTotal } from "../lib/milestones";
import { formatDay } from "../lib/dates";
import { FieldError } from "./FieldError";
import { EVENT_TYPES, type Milestone } from "../types";

interface BuilderState {
  rows: Milestone[];
  /** Problems the service found, by row index (`-1` for the whole list) and field. */
  problems: Record<number, Record<string, string>>;
  disabled: boolean;
  update: (index: number, change: Partial<Milestone>) => void;
}

const BuilderContext = createContext<BuilderState | null>(null);

function useBuilder() {
  const state = useContext(BuilderContext);
  if (!state)
    throw new Error("MilestoneBuilder parts must sit inside MilestoneBuilder");
  return state;
}

/**
 * Compound editor of the milestones cut from the workflow: `MilestoneBuilder` holds the rows and
 * the service's problems, `MilestoneBuilder.Table` edits them, `MilestoneBuilder.Total` shows the
 * split. A screen arranges the parts it needs (the review shows the table read-only, `disabled`).
 * The number and order of milestones follow the workflow, so rows are edited, never added.
 */
export function MilestoneBuilder({
  value,
  onChange,
  problems = {},
  disabled = false,
  children,
}: {
  value: Milestone[];
  onChange?: (rows: Milestone[]) => void;
  problems?: Record<number, Record<string, string>>;
  disabled?: boolean;
  children: ReactNode;
}) {
  const update = (index: number, change: Partial<Milestone>) =>
    onChange?.(
      value.map((row, i) =>
        i === index ? { ...row, ...change, source: "EDITED" } : row,
      ),
    );
  return (
    <BuilderContext.Provider
      value={{ rows: value, problems, disabled, update }}
    >
      {children}
    </BuilderContext.Provider>
  );
}

function MilestoneTable() {
  const { t } = useTranslation("contracts");
  const { t: td } = useTranslation("domain");
  const { rows, problems, disabled, update } = useBuilder();
  const errorText = useErrorText();
  const problem = (index: number, field: string) => problems[index]?.[field];
  const yesNo = (on: boolean) =>
    t(on ? "draft.milestones.yes" : "draft.milestones.no");
  const eventOptions = EVENT_TYPES.map((value) => ({
    value,
    label: td(`eventType.${value}`),
  }));

  return (
    <Table<Milestone>
      rowKey="sequence"
      dataSource={rows}
      pagination={false}
      size="middle"
      // Read-only rows are plain text and fit; inputs need the room.
      scroll={disabled ? undefined : { x: 980 }}
      data-testid="milestone-table"
      columns={[
        {
          key: "sequence",
          title: t("draft.milestones.sequence"),
          width: 64,
          render: (_, row) => row.sequence,
        },
        {
          key: "name",
          title: t("draft.milestones.name"),
          render: (_, row, index) => (
            <Space orientation="vertical" size={0}>
              <Typography.Text strong>
                {td(`milestoneType.${row.type}`, { defaultValue: row.name })}
              </Typography.Text>
              {row.source === "EDITED" ? (
                <Tag color="processing">{t("draft.milestones.edited")}</Tag>
              ) : null}
              {problem(index, "row") ? (
                <Typography.Text type="danger">
                  {errorText(problem(index, "row"))}
                </Typography.Text>
              ) : null}
            </Space>
          ),
        },
        {
          key: "paymentPercent",
          title: t("draft.milestones.paymentPercent"),
          width: 120,
          render: (_, row, index) =>
            disabled ? (
              formatDecimalString(row.paymentPercent)
            ) : (
              <FieldError code={problem(index, "paymentPercent")}>
                <Input
                  value={row.paymentPercent}
                  disabled={disabled}
                  inputMode="decimal"
                  aria-label={`${t("draft.milestones.paymentPercent")} ${row.sequence}`}
                  onChange={(e) =>
                    update(index, { paymentPercent: e.target.value })
                  }
                />
              </FieldError>
            ),
        },
        {
          key: "plannedVnd",
          title: t("draft.milestones.plannedVnd"),
          align: "right",
          width: 130,
          // The service's amount for the saved share; it recomputes on save.
          render: (_, row) => formatDecimalString(row.plannedVnd),
        },
        {
          key: "dueDate",
          title: t("draft.milestones.dueDate"),
          width: 160,
          render: (_, row, index) =>
            disabled ? (
              formatDay(row.dueDate)
            ) : (
              <FieldError code={problem(index, "dueDate")}>
                <DatePicker
                  // A missing date stays empty instead of reading as today.
                  value={row.dueDate ? dayjs(row.dueDate) : null}
                  format="DD/MM/YYYY"
                  allowClear={false}
                  disabled={disabled}
                  aria-label={`${t("draft.milestones.dueDate")} ${row.sequence}`}
                  onChange={(date) =>
                    date &&
                    update(index, { dueDate: date.format("YYYY-MM-DD") })
                  }
                />
              </FieldError>
            ),
        },
        {
          key: "eventTypes",
          title: t("draft.milestones.eventTypes"),
          width: 260,
          render: (_, row, index) =>
            disabled ? (
              <Space size={[4, 4]} wrap>
                {(row.eventTypes ?? []).map((type) => (
                  <Tag key={type}>{td(`eventType.${type}`)}</Tag>
                ))}
              </Space>
            ) : (
              <FieldError code={problem(index, "eventTypes")}>
                <Select
                  mode="multiple"
                  value={row.eventTypes}
                  disabled={disabled}
                  style={{ width: "100%" }}
                  aria-label={`${t("draft.milestones.eventTypes")} ${row.sequence}`}
                  options={eventOptions}
                  onChange={(eventTypes) => update(index, { eventTypes })}
                />
              </FieldError>
            ),
        },
        {
          key: "latePenalty",
          title: t("draft.milestones.latePenalty"),
          width: 110,
          render: (_, row, index) =>
            disabled ? (
              yesNo(!!row.latePenalty)
            ) : (
              <Switch
                checked={row.latePenalty}
                disabled={disabled}
                aria-label={`${t("draft.milestones.latePenalty")} ${row.sequence}`}
                onChange={(latePenalty) => update(index, { latePenalty })}
              />
            ),
        },
        {
          key: "approval",
          title: t("draft.milestones.approval"),
          width: 100,
          render: (_, row, index) =>
            disabled ? (
              yesNo(row.approval === "CONTRACT")
            ) : (
              <Switch
                checked={row.approval === "CONTRACT"}
                disabled={disabled}
                aria-label={`${t("draft.milestones.approval")} ${row.sequence}`}
                onChange={(on) =>
                  update(index, { approval: on ? "CONTRACT" : "NONE" })
                }
              />
            ),
        },
      ]}
    />
  );
}

/**
 * The shares added up, a hint for the drafter before saving (the service decides, BR-A03), and the
 * service's problem with the whole list if it named one.
 */
function MilestoneTotal() {
  const { t } = useTranslation("contracts");
  const errorText = useErrorText();
  const { rows, problems } = useBuilder();
  const listProblem = problems[-1]?.row;
  const total = splitTotal(rows);
  const complete = total === "100.00";
  return (
    <Space orientation="vertical" size={8} style={{ width: "100%" }}>
      <Typography.Text
        strong
        type={complete ? "success" : "warning"}
        data-testid="milestone-total"
      >
        {t("draft.milestones.total", {
          total: formatDecimalString(total),
        })}
        {complete ? null : ` · ${t("draft.milestones.totalHint")}`}
      </Typography.Text>
      {listProblem ? (
        <Alert type="error" showIcon title={errorText(listProblem)} />
      ) : null}
    </Space>
  );
}

/**
 * Two cards under the table, as the CodeCash digitising screen had: who approves a milestone that
 * needs the contract's approval (the policy), and the milestones added up against the contract
 * value. The amounts are the service's (recomputed on save); the screen only adds them up to show.
 */
function MilestoneSummary({
  approvalPolicy,
  valueVnd,
}: {
  approvalPolicy: string;
  valueVnd: string;
}) {
  const { t } = useTranslation("contracts");
  const { t: td } = useTranslation("domain");
  const errorText = useErrorText();
  const { rows, problems } = useBuilder();
  const planned = addVnd(...rows.map((row) => row.plannedVnd));
  const total = splitTotal(rows);
  const complete = total === "100.00";
  const listProblem = problems[-1]?.row;
  const matches = complete && compareVnd(planned, valueVnd) === 0;
  return (
    <Row gutter={[16, 16]} data-testid="milestone-summary">
      <Col xs={24} md={12}>
        <Card size="small" style={{ height: "100%" }}>
          <Typography.Text type="secondary">
            {t("draft.milestones.approverTitle")}
          </Typography.Text>
          <div>
            <Typography.Text strong>
              {td(`policy.${approvalPolicy}`)}
            </Typography.Text>
          </div>
        </Card>
      </Col>
      <Col xs={24} md={12}>
        <Card size="small" style={{ height: "100%" }}>
          <Typography.Text type="secondary">
            {t("draft.milestones.sumTitle")}
          </Typography.Text>
          <div>
            <Typography.Text strong>
              <Money value={planned} context="full" />
            </Typography.Text>
            <Typography.Text type="secondary" data-testid="milestone-total">
              {" · "}
              {t("draft.milestones.total", {
                total: formatDecimalString(total),
              })}
            </Typography.Text>
          </div>
          <Typography.Text
            type={matches ? "success" : "warning"}
            strong
            data-testid="milestone-match"
          >
            {t(
              matches
                ? "draft.milestones.matches"
                : complete
                  ? "draft.milestones.recomputed"
                  : "draft.milestones.totalHint",
            )}
          </Typography.Text>
        </Card>
      </Col>
      {listProblem ? (
        <Col span={24}>
          <Alert type="error" showIcon title={errorText(listProblem)} />
        </Col>
      ) : null}
    </Row>
  );
}

MilestoneBuilder.Table = MilestoneTable;
MilestoneBuilder.Total = MilestoneTotal;
MilestoneBuilder.Summary = MilestoneSummary;

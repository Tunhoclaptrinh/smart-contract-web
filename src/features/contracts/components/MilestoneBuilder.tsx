import { createContext, useContext, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import dayjs from "dayjs";
import {
  Alert,
  DatePicker,
  Form,
  Input,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Typography,
} from "antd";
import { formatDecimalString } from "@/shared/lib/format";
import { isSplitComplete, splitTotal } from "../lib/milestones";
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
  const problem = (index: number, field: string) => problems[index]?.[field];
  const status = (index: number, field: string) =>
    problem(index, field) ? ("error" as const) : undefined;
  const help = (index: number, field: string) => {
    const code = problem(index, field);
    return code
      ? t(`errors.${code}`, { defaultValue: t("errors.INVALID") })
      : null;
  };

  return (
    <Table<Milestone>
      rowKey="sequence"
      dataSource={rows}
      pagination={false}
      size="middle"
      scroll={{ x: 980 }}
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
              {help(index, "row") ? (
                <Typography.Text type="danger">
                  {help(index, "row")}
                </Typography.Text>
              ) : null}
            </Space>
          ),
        },
        {
          key: "paymentPercent",
          title: t("draft.milestones.paymentPercent"),
          width: 120,
          render: (_, row, index) => (
            <Form.Item
              noStyle={!problem(index, "paymentPercent")}
              validateStatus={status(index, "paymentPercent")}
              help={help(index, "paymentPercent")}
              style={{ margin: 0 }}
            >
              <Input
                value={row.paymentPercent}
                disabled={disabled}
                inputMode="decimal"
                aria-label={`${t("draft.milestones.paymentPercent")} ${row.sequence}`}
                onChange={(e) =>
                  update(index, { paymentPercent: e.target.value })
                }
              />
            </Form.Item>
          ),
        },
        {
          key: "valueMillion",
          title: t("draft.milestones.valueMillion"),
          align: "right",
          width: 130,
          // The service's amount for the saved share; it recomputes on save.
          render: (_, row) => formatDecimalString(row.valueMillion),
        },
        {
          key: "dueDate",
          title: t("draft.milestones.dueDate"),
          width: 160,
          render: (_, row, index) => (
            <Form.Item
              noStyle={!problem(index, "dueDate")}
              validateStatus={status(index, "dueDate")}
              help={help(index, "dueDate")}
              style={{ margin: 0 }}
            >
              <DatePicker
                value={dayjs(row.dueDate)}
                format="DD/MM/YYYY"
                allowClear={false}
                disabled={disabled}
                aria-label={`${t("draft.milestones.dueDate")} ${row.sequence}`}
                onChange={(date) =>
                  date && update(index, { dueDate: date.format("YYYY-MM-DD") })
                }
              />
            </Form.Item>
          ),
        },
        {
          key: "eventTypes",
          title: t("draft.milestones.eventTypes"),
          width: 260,
          render: (_, row, index) => (
            <Select
              mode="multiple"
              value={row.eventTypes}
              disabled={disabled}
              style={{ width: "100%" }}
              aria-label={`${t("draft.milestones.eventTypes")} ${row.sequence}`}
              options={EVENT_TYPES.map((value) => ({
                value,
                label: td(`eventType.${value}`),
              }))}
              onChange={(eventTypes) => update(index, { eventTypes })}
            />
          ),
        },
        {
          key: "latePenalty",
          title: t("draft.milestones.latePenalty"),
          width: 110,
          render: (_, row, index) => (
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
          render: (_, row, index) => (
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

/** The shares added up, and the service's problem with the whole list if it named one. */
function MilestoneTotal() {
  const { t } = useTranslation("contracts");
  const { rows, problems } = useBuilder();
  const listProblem = problems[-1]?.row;
  const complete = isSplitComplete(rows);
  return (
    <Space orientation="vertical" size={8} style={{ width: "100%" }}>
      <Typography.Text
        strong
        type={complete ? "success" : "warning"}
        data-testid="milestone-total"
      >
        {t("draft.milestones.total", {
          total: formatDecimalString(splitTotal(rows)),
        })}
        {complete ? null : ` · ${t("draft.milestones.totalHint")}`}
      </Typography.Text>
      {listProblem ? (
        <Alert
          type="error"
          showIcon
          title={t(`errors.${listProblem}`, {
            defaultValue: t("errors.INVALID"),
          })}
        />
      ) : null}
    </Space>
  );
}

MilestoneBuilder.Table = MilestoneTable;
MilestoneBuilder.Total = MilestoneTotal;

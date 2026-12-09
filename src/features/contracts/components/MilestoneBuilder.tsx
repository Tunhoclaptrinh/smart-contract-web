import "../registerLocales";
import { createContext, useContext, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import dayjs from "dayjs";
import {
  Alert,
  Button,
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
  Tooltip,
  Typography,
} from "antd";
import { formatDecimalString } from "@/shared/lib/format";
import { Money } from "@/shared/ui/Money";
import { DeleteOutlined, PlusOutlined } from "@ant-design/icons";
import { useErrorText } from "../lib/errorText";
import {
  deviationOf,
  isPriced,
  milestoneLabel,
  newMilestone,
  splitTotal,
  UNPRICED,
} from "../lib/milestones";
import { formatDay } from "../lib/dates";
import styles from "./MilestoneBuilder.module.css";
import { FieldError } from "./FieldError";
import { useEvidenceTypes } from "../hooks/useCatalog";
import {
  CUSTOM_MILESTONE,
  type Milestone,
  type MilestoneTypeRow,
  type RemovedMilestone,
} from "../types";

interface BuilderState {
  rows: Milestone[];
  /** Problems the service found, by row index (`-1` for the whole list) and field. */
  problems: Record<number, Record<string, string>>;
  disabled: boolean;
  update: (index: number, change: Partial<Milestone>) => void;
  /** The milestone types a row may be added from; none: the rows stay as cut. */
  addable: MilestoneTypeRow[];
  add: (type: MilestoneTypeRow) => void;
  remove: (index: number) => void;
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
 * split, `MilestoneBuilder.Add` adds one of a milestone type of the rule set (`addable`). A screen
 * arranges the parts it needs (the review shows the table read-only, `disabled`). Without
 * `addable`, the rows stay as the workflow cut them (digitising matches a document).
 */
export function MilestoneBuilder({
  value,
  onChange,
  problems = {},
  disabled = false,
  addable = [],
  children,
}: {
  value: Milestone[];
  onChange?: (rows: Milestone[]) => void;
  problems?: Record<number, Record<string, string>>;
  disabled?: boolean;
  addable?: MilestoneTypeRow[];
  children: ReactNode;
}) {
  const update = (index: number, change: Partial<Milestone>) =>
    onChange?.(
      value.map((row, i) =>
        i === index
          ? {
              ...row,
              ...change,
              // A new share leaves the old amount behind: the service prices it on save.
              ...(change.paymentPercent !== undefined &&
              change.paymentPercent !== row.paymentPercent
                ? { plannedVnd: UNPRICED }
                : {}),
              source: row.source === "ADDED" ? "ADDED" : "EDITED",
            }
          : row,
      ),
    );
  const add = (type: MilestoneTypeRow) =>
    onChange?.([...value, newMilestone(type, value)]);
  // Without a row the service splits the value again: every amount waits for the save.
  const remove = (index: number) =>
    onChange?.(
      value
        .filter((_, i) => i !== index)
        .map((row) => ({ ...row, plannedVnd: UNPRICED })),
    );
  return (
    <BuilderContext.Provider
      value={{
        rows: value,
        problems,
        disabled,
        update,
        addable: disabled ? [] : addable,
        add,
        remove,
      }}
    >
      {children}
    </BuilderContext.Provider>
  );
}

function EvidenceNote({
  value,
  required,
  code,
  label,
  onChange,
}: {
  value: string;
  required: boolean;
  code?: string;
  label: string;
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation("contracts");
  const [expanded, setExpanded] = useState(false);
  return required || expanded || !!value || !!code ? (
    <FieldError code={code}>
      <Input.TextArea
        value={value}
        maxLength={500}
        autoSize={{ minRows: 2, maxRows: 4 }}
        placeholder={t(
          required
            ? "draft.milestones.evidenceNoteCustom"
            : "draft.milestones.evidenceNotePlaceholder",
        )}
        aria-label={label}
        onChange={(event) => onChange(event.target.value)}
      />
    </FieldError>
  ) : (
    <Button
      type="link"
      size="small"
      icon={<PlusOutlined />}
      className={styles.noteAction}
      aria-label={label}
      onClick={() => setExpanded(true)}
    >
      {t("draft.milestones.addEvidenceNote")}
    </Button>
  );
}

function MilestoneTable() {
  const { t } = useTranslation("contracts");
  const { t: td } = useTranslation("domain");
  const { rows, problems, disabled, update, addable, remove } = useBuilder();
  const errorText = useErrorText();
  const problem = (index: number, field: string) => problems[index]?.[field];
  // Numbers as they will be saved: the order shown.
  const numberOf = (row: Milestone) => rows.indexOf(row) + 1;
  const yesNo = (on: boolean) =>
    t(on ? "draft.milestones.yes" : "draft.milestones.no");
  const evidence = useEvidenceTypes();

  return (
    <Table<Milestone>
      rowKey="sequence"
      dataSource={rows}
      pagination={false}
      size="middle"
      // Read-only rows are plain text and fit; inputs need the room.
      scroll={disabled ? undefined : { x: 1180 }}
      data-testid="milestone-table"
      columns={[
        {
          key: "sequence",
          title: t("draft.milestones.sequence"),
          width: 64,
          render: (_, row) => numberOf(row),
        },
        {
          key: "name",
          // Beside the document (step 2 is split), the name keeps a readable width.
          width: 200,
          title: t("draft.milestones.name"),
          render: (_, row, index) => (
            <Space orientation="vertical" size={0}>
              {row.type === CUSTOM_MILESTONE && !disabled ? (
                // A "Mốc khác" is named by the drafter.
                <FieldError code={problem(index, "name")}>
                  <Input
                    value={row.name}
                    maxLength={120}
                    placeholder={t("draft.milestones.customPlaceholder")}
                    aria-label={`${t("draft.milestones.name")} ${numberOf(row)}`}
                    status={row.name.trim() ? undefined : "warning"}
                    onChange={(e) => update(index, { name: e.target.value })}
                  />
                </FieldError>
              ) : (
                <Typography.Text strong>
                  {milestoneLabel(row, td)}
                </Typography.Text>
              )}
              {row.type === CUSTOM_MILESTONE ? (
                <Typography.Text type="secondary">
                  {t("draft.milestones.customHint")}
                </Typography.Text>
              ) : null}
              {row.source === "EDITED" ? (
                <Tag color="processing">{t("draft.milestones.edited")}</Tag>
              ) : null}
              {row.source === "ADDED" ? (
                <Tag color="warning">{t("draft.milestones.added")}</Tag>
              ) : null}
              {problem(index, "type") ? (
                <Typography.Text type="danger">
                  {errorText(problem(index, "type"))}
                </Typography.Text>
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
                  aria-label={`${t("draft.milestones.paymentPercent")} ${numberOf(row)}`}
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
          // The service's amount for the saved share; a changed share waits for the save.
          render: (_, row) =>
            isPriced(row) ? (
              formatDecimalString(row.plannedVnd)
            ) : (
              <Typography.Text type="secondary" data-testid="amount-on-save">
                {t("draft.milestones.amountOnSave")}
              </Typography.Text>
            ),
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
                  aria-label={`${t("draft.milestones.dueDate")} ${numberOf(row)}`}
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
              <Space orientation="vertical" size={4}>
                <Space size={[4, 4]} wrap>
                  {(row.eventTypes ?? []).map((type) => (
                    <Tag key={type}>{td(`eventType.${type}`)}</Tag>
                  ))}
                </Space>
                {row.evidenceNote ? (
                  <Typography.Text type="secondary">
                    {t("draft.milestones.evidenceNoteShown", {
                      note: row.evidenceNote,
                    })}
                  </Typography.Text>
                ) : null}
              </Space>
            ) : (
              <div className={styles.evidence}>
                <FieldError code={problem(index, "eventTypes")}>
                  <Select
                    mode="multiple"
                    value={row.eventTypes}
                    disabled={disabled}
                    className={styles.evidenceSelect}
                    maxTagCount="responsive"
                    maxTagPlaceholder={(omitted) => (
                      <Tooltip
                        title={omitted.map((item) => item.label).join(", ")}
                      >
                        +{omitted.length}
                      </Tooltip>
                    )}
                    aria-label={`${t("draft.milestones.eventTypes")} ${numberOf(row)}`}
                    options={evidence.options(undefined, row.eventTypes ?? [])}
                    onChange={(eventTypes) => update(index, { eventTypes })}
                  />
                </FieldError>
                <EvidenceNote
                  value={row.evidenceNote ?? ""}
                  required={row.type === CUSTOM_MILESTONE}
                  code={problem(index, "evidenceNote")}
                  label={`${t("draft.milestones.evidenceNote")} ${numberOf(row)}`}
                  onChange={(evidenceNote) => update(index, { evidenceNote })}
                />
              </div>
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
                aria-label={`${t("draft.milestones.latePenalty")} ${numberOf(row)}`}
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
                // A "Mốc khác" is always approved by a person.
                disabled={disabled || row.type === CUSTOM_MILESTONE}
                aria-label={`${t("draft.milestones.approval")} ${numberOf(row)}`}
                onChange={(on) =>
                  update(index, { approval: on ? "CONTRACT" : "NONE" })
                }
              />
            ),
        },
        ...(addable.length
          ? [
              {
                key: "remove",
                width: 56,
                render: (_: unknown, row: Milestone, index: number) => (
                  <Button
                    type="text"
                    danger
                    icon={<DeleteOutlined />}
                    // At least one milestone stays.
                    disabled={rows.length <= 1}
                    aria-label={t("draft.milestones.remove", {
                      no: numberOf(row),
                    })}
                    onClick={() => remove(index)}
                    data-testid={`milestone-remove-${numberOf(row)}`}
                  />
                ),
              },
            ]
          : []),
      ]}
    />
  );
}

/** The most milestones a contract carries (the service's limit). */
const MAX_MILESTONES = 8;

/**
 * Adding a milestone of a type the contract's rule set scores (decision can then release it): it
 * comes with the type's name, documents and penalty, due with the last one; the drafter sets its
 * share and date. Nothing shows when the rows may not change.
 */
function MilestoneAdd() {
  const { t } = useTranslation("contracts");
  const { rows, addable, add } = useBuilder();
  const [picking, setPicking] = useState(false);
  if (!addable.length) return null;
  const full = rows.length >= MAX_MILESTONES;
  return (
    <div className={styles.add}>
      {picking ? (
        <Select<string>
          autoFocus
          open
          style={{ width: 320 }}
          placeholder={t("draft.milestones.addPlaceholder")}
          aria-label={t("draft.milestones.add")}
          options={addable.map((type) => ({
            value: type.type,
            label: type.name,
          }))}
          onChange={(value) => {
            const type = addable.find((item) => item.type === value);
            if (type) add(type);
            setPicking(false);
          }}
          onBlur={() => setPicking(false)}
          data-testid="milestone-add-type"
        />
      ) : (
        <Button
          type="dashed"
          icon={<PlusOutlined />}
          disabled={full}
          onClick={() => setPicking(true)}
          data-testid="milestone-add"
        >
          {full ? t("draft.milestones.full") : t("draft.milestones.add")}
        </Button>
      )}
    </div>
  );
}

/**
 * How the milestones differ from the milestone template (`removedMilestones` and ADDED rows), for
 * the drafter and for whoever reviews the draft before signing. Nothing when they do not.
 */
function MilestoneDeviation({
  removed = [],
  saved = [],
}: {
  /** The template's milestones removed and saved (`contract.removedMilestones`). */
  removed?: RemovedMilestone[];
  /** The rows as saved: those no longer shown are removed too, once saved. */
  saved?: Milestone[];
}) {
  const { t } = useTranslation("contracts");
  const { t: td } = useTranslation("domain");
  const { rows } = useBuilder();
  const removedNow = saved.filter(
    (row) => !rows.some((shown) => shown.sequence === row.sequence),
  );
  const deviation = deviationOf(rows, removed, removedNow);
  if (!deviation.added.length && !deviation.removed.length) return null;
  const names = (items: { type: string; name: string }[]) =>
    items
      .map(
        (item) =>
          milestoneLabel(item, td) || t("draft.milestones.customUnnamed"),
      )
      .join(", ");
  return (
    <Alert
      type="warning"
      showIcon
      style={{ marginBottom: 12 }}
      data-testid="milestone-deviation"
      title={t("draft.milestones.deviation")}
      description={[
        deviation.added.length
          ? t("draft.milestones.deviationAdded", {
              names: names(deviation.added),
            })
          : null,
        deviation.removed.length
          ? t("draft.milestones.deviationRemoved", {
              names: names(deviation.removed),
            })
          : null,
      ]
        .filter(Boolean)
        .join(" · ")}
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
 * Two cards under the table: who approves a milestone that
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
  // Every amount still the service's split: it splits the whole value (the last share takes the
  // remainder), so the amounts add up to the contract's value and nothing is summed here.
  const priced = rows.length > 0 && rows.every(isPriced);
  const planned = priced ? valueVnd : null;
  const total = splitTotal(rows);
  const complete = total === "100.00";
  const listProblem = problems[-1]?.row;
  const matches = complete && priced;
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
              {planned === null ? (
                t("draft.milestones.amountOnSave")
              ) : (
                <Money value={planned} context="full" />
              )}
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
MilestoneBuilder.Add = MilestoneAdd;
MilestoneBuilder.Deviation = MilestoneDeviation;

import "../registerLocales";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation } from "@tanstack/react-query";
import {
  Alert,
  App as AntApp,
  Button,
  Checkbox,
  Flex,
  Modal,
  Space,
  Tag,
  Tooltip,
  Typography,
} from "antd";
import {
  CheckOutlined,
  FileSearchOutlined,
  WarningOutlined,
} from "@ant-design/icons";
import { formatDecimalString, formatMoney } from "@/shared/lib/format";
import { formatDay } from "../lib/dates";
import { problemOf } from "../lib/draftForm";
import { milestoneLabel } from "../lib/milestones";
import { PdfQuote } from "./PdfQuote";
import styles from "./ReadReview.module.css";
import {
  NoText,
  readContract,
  rowsFromSuggestions,
  type ContractReading,
} from "../lib/suggestions";
import {
  CUSTOM_MILESTONE,
  type Contract,
  type Milestone,
  type MilestoneSuggestion,
  type MilestoneSuggestions,
  type MilestoneTypeRow,
} from "../types";

/**
 * "Gợi ý mốc từ file hợp đồng": for a contract the company drafted itself, a model reads the
 * payment milestones in its PDF and types them from the rule set. Nothing is trusted: the drafter
 * checks each one against the sentence it came from and confirms it; only then do the confirmed
 * rows replace the table, still to be saved with "Lưu các mốc".
 */
export function MilestoneSuggest({
  contract,
  types,
  current,
  onApply,
  opened = null,
  onClosed,
}: {
  contract: Pick<Contract, "type" | "valueVnd" | "startDate" | "endDate">;
  types: MilestoneTypeRow[];
  /** The rows on screen: a suggestion of a type they hold takes that row. */
  current: Milestone[];
  onApply: (rows: Milestone[]) => void;
  /** Read on step 1 from the contract file: shown at once, without reading the file again. */
  opened?: ContractReading | null;
  onClosed?: () => void;
}) {
  const { t } = useTranslation("contracts");
  const { t: td } = useTranslation("domain");
  const typeName = (code: string) =>
    td(`contractType.${code}`, { defaultValue: code });
  const { message } = AntApp.useApp();
  const input = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState<ContractReading | null>(opened);
  const result: MilestoneSuggestions | null = reading?.result ?? null;
  // The suggestion whose sentence the file beside the table shows.
  const [selected, setSelected] = useState(1);
  const [confirmed, setConfirmed] = useState<Set<number>>(new Set());
  const read = useMutation({
    mutationFn: async (file: File) => ({
      file,
      type: contract.type,
      result: await readContract(file, {
        type: contract.type,
        valueVnd: contract.valueVnd,
        startDate: contract.startDate,
        endDate: contract.endDate,
      }),
    }),
    onSuccess: (data) => {
      setConfirmed(new Set());
      setSelected(1);
      setTaken(new Set());
      setReading(data);
    },
  });
  const failure = read.error
    ? read.error instanceof NoText
      ? "NO_TEXT"
      : problemOf(read.error).code
    : null;

  const close = () => {
    setReading(null);
    onClosed?.();
  };
  const apply = () => {
    if (!result) return;
    onApply(rowsFromSuggestions(all, types, current));
    message.success(t("draft.suggest.applied"));
    close();
  };
  // The milestones whose suggested date the drafter took for a relative deadline.
  const [taken, setTaken] = useState<Set<number>>(new Set());
  const take = (sequence: number, on: boolean) =>
    setTaken((current) => {
      const next = new Set(current);
      if (on) next.add(sequence);
      else next.delete(sequence);
      return next;
    });
  const all = (result?.milestones ?? []).map((m) =>
    taken.has(m.sequence) && m.suggestedDueDate
      ? {
          ...m,
          dueDate: m.suggestedDueDate,
          problems: m.problems.filter((p) => p !== "DUE_DATE_MISSING"),
        }
      : m,
  );
  /** Confirming one goes on to the next not confirmed yet: the file marks its sentence. */
  const confirm = (sequence: number, on: boolean) => {
    const next = new Set(confirmed);
    if (on) next.add(sequence);
    else next.delete(sequence);
    setConfirmed(next);
    const after = all.find(
      (m) => m.sequence > sequence && !next.has(m.sequence),
    );
    const open = after ?? all.find((m) => !next.has(m.sequence));
    if (on && open) setSelected(open.sequence);
  };
  const ready = all.length > 0 && all.every((m) => confirmed.has(m.sequence));
  // Read on step 1 with another contract type than the draft's (the drafter kept their own): its
  // milestone types may not be the draft's, so reading again with the draft's type is offered.
  const typedAs = reading
    ? (reading.type ?? result?.terms.contractType ?? null)
    : null;
  const otherType = reading !== null && typedAs !== contract.type;
  const offered = (type: string) => types.some((row) => row.type === type);
  const shown = all.find((m) => m.sequence === selected) ?? all[0];

  return (
    <>
      <Flex gap={8} align="center" wrap>
        <Button
          icon={<FileSearchOutlined />}
          loading={read.isPending}
          onClick={() => input.current?.click()}
          data-testid="milestones-suggest"
        >
          {t("draft.suggest.open")}
        </Button>
        <Typography.Text type="secondary">
          {t(read.isPending ? "draft.suggest.reading" : "draft.suggest.hint")}
        </Typography.Text>
        <input
          ref={input}
          type="file"
          accept="application/pdf,.pdf"
          hidden
          aria-label={t("draft.suggest.file")}
          data-testid="milestones-suggest-file"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) read.mutate(file);
          }}
        />
      </Flex>
      {failure && (
        <Alert
          type={failure === "MILESTONE_READER_UNAVAILABLE" ? "info" : "warning"}
          showIcon
          title={t(`draft.suggest.errors.${failure}`, {
            defaultValue: t("draft.suggest.errors.UNKNOWN"),
          })}
          data-testid="milestones-suggest-error"
        />
      )}
      <Modal
        open={result !== null}
        width="min(1440px, 96vw)"
        title={t("draft.suggest.title")}
        onCancel={close}
        footer={
          <Flex justify="space-between" align="center" gap={12} wrap>
            <Typography.Text type="secondary">
              {t("draft.suggest.progress", {
                done: confirmed.size,
                count: all.length,
              })}
            </Typography.Text>
            <Space>
              <Button onClick={close}>{t("draft.suggest.cancel")}</Button>
              <Button
                type="primary"
                disabled={!ready}
                onClick={apply}
                data-testid="milestones-suggest-apply"
              >
                {t("draft.suggest.apply", { count: all.length })}
              </Button>
            </Space>
          </Flex>
        }
      >
        {result && (
          <Space orientation="vertical" size={12} style={{ width: "100%" }}>
            <Alert
              type="info"
              showIcon
              title={t("draft.suggest.intro", {
                count: all.length,
                total: formatDecimalString(result.totalPercent),
              })}
            />
            {otherType ? (
              <Alert
                type="warning"
                showIcon
                data-testid="milestones-suggest-other-type"
                title={t(
                  typedAs
                    ? "draft.suggest.otherType"
                    : "draft.suggest.unknownType",
                  {
                    read: typedAs ? typeName(typedAs) : "",
                    draft: typeName(contract.type),
                  },
                )}
                action={
                  <Button
                    size="small"
                    loading={read.isPending}
                    onClick={() => reading && read.mutate(reading.file)}
                    data-testid="milestones-suggest-reread"
                  >
                    {t("draft.suggest.reread", {
                      draft: typeName(contract.type),
                    })}
                  </Button>
                }
              />
            ) : null}
            {result.problems.map((problem) => (
              <Alert
                key={problem}
                type="warning"
                showIcon
                title={t(`draft.suggest.readProblems.${problem}`, {
                  total: formatDecimalString(result.totalPercent),
                })}
              />
            ))}
            <Schedule
              rows={all}
              total={result.totalPercent}
              missing={result.missingPercent}
              selected={shown?.sequence}
              confirmed={confirmed}
              onSelect={setSelected}
            />
            <div className={styles.split}>
              <div className={styles.doc}>
                {reading && shown ? (
                  <PdfQuote
                    file={reading.file}
                    page={shown.page}
                    quote={shown.quote}
                  />
                ) : null}
              </div>
              <div
                className={styles.list}
                data-testid="milestones-suggest-table"
              >
                {all.map((row) => (
                  <SuggestionItem
                    key={row.sequence}
                    row={row}
                    selected={row.sequence === shown?.sequence}
                    confirmed={confirmed.has(row.sequence)}
                    onSelect={() => setSelected(row.sequence)}
                    onConfirm={(on) => confirm(row.sequence, on)}
                    start={contract.startDate}
                    taken={taken.has(row.sequence)}
                    onTake={(on) => take(row.sequence, on)}
                    offered={offered(row.type)}
                  />
                ))}
              </div>
            </div>
          </Space>
        )}
      </Modal>
    </>
  );
}

/** One milestone read: its condition, share and date, the sentence, and the drafter's check. */
function SuggestionItem({
  row,
  selected,
  confirmed,
  onSelect,
  onConfirm,
  start,
  taken,
  onTake,
  offered,
}: {
  row: MilestoneSuggestion;
  selected: boolean;
  confirmed: boolean;
  onSelect: () => void;
  onConfirm: (on: boolean) => void;
  /** The contract's start date: the signing day the suggested date assumes. */
  start?: string;
  /** The drafter took the suggested date for its relative deadline. */
  taken: boolean;
  onTake: (on: boolean) => void;
  /** The draft's rule set offers its type; one it does not becomes "Mốc khác" on applying. */
  offered: boolean;
}) {
  const { t } = useTranslation("contracts");
  const { t: td } = useTranslation("domain");
  // "Mốc khác": none of the draft's milestone types fits, or the type was read for another one.
  const custom = row.type === CUSTOM_MILESTONE || !offered;
  const cares = [
    ...row.problems.map((problem) => t(`draft.suggest.problems.${problem}`)),
    ...(!offered && row.type !== CUSTOM_MILESTONE
      ? [t("draft.suggest.notOffered")]
      : []),
    ...(row.confidence === "low" ? [t("draft.suggest.lowConfidence")] : []),
  ];
  return (
    <div
      role="group"
      tabIndex={0}
      aria-current={selected || undefined}
      aria-label={t("draft.suggest.itemLabel", { no: row.sequence })}
      className={[
        styles.item,
        selected ? styles.selected : "",
        confirmed ? styles.done : "",
      ].join(" ")}
      onClick={onSelect}
      onKeyDown={(event) => {
        if (event.target === event.currentTarget && event.key === "Enter")
          onSelect();
      }}
    >
      <div className={styles.head}>
        <span className={styles.number}>
          {confirmed ? <CheckOutlined /> : row.sequence}
        </span>
        <span className={styles.name}>
          {custom ? row.name : milestoneLabel(row, td)}
          {custom ? (
            <Tooltip title={t("draft.suggest.customHint")}>
              <Tag color="purple" style={{ marginInlineStart: 8 }}>
                {t("draft.suggest.custom")}
              </Tag>
            </Tooltip>
          ) : null}
        </span>
        <span className={styles.figure}>
          <span className={styles.share}>
            {row.paymentPercent
              ? `${formatDecimalString(row.paymentPercent)}%`
              : "—"}
          </span>
          {row.amountVnd ? (
            <span className={styles.amount}>{formatMoney(row.amountVnd)}</span>
          ) : null}
        </span>
      </div>
      <div className={`${styles.body} ${styles.indented}`}>
        {row.type === CUSTOM_MILESTONE ? (
          <span data-testid="suggestion-custom-note">
            {t("draft.suggest.customNote")}
          </span>
        ) : null}
        {row.dueDate ? (
          <span>
            {t("draft.suggest.due", { date: formatDay(row.dueDate) })}
            {taken ? (
              <Tag color="blue" style={{ marginInlineStart: 8 }}>
                {t("draft.suggest.suggestedTag")}
              </Tag>
            ) : null}
          </span>
        ) : (
          <span className={styles.warn}>
            {t("draft.suggest.dueText", {
              text: row.dueText ?? t("draft.suggest.noDate"),
            })}
          </span>
        )}
        {taken ? (
          <span>
            {t("draft.suggest.takenNote", { text: row.dueText ?? "" })}{" "}
            <Button
              type="link"
              size="small"
              style={{ padding: 0, height: "auto" }}
              onClick={(event) => {
                event.stopPropagation();
                onTake(false);
              }}
            >
              {t("draft.suggest.untake")}
            </Button>
          </span>
        ) : !row.dueDate && row.suggestedDueDate ? (
          <div className={styles.suggest} data-testid="suggested-due">
            <span>
              {t("draft.suggest.ifSigned", {
                start: start ? formatDay(start) : "",
                date: formatDay(row.suggestedDueDate),
              })}
            </span>
            <Button
              size="small"
              type="primary"
              ghost
              onClick={(event) => {
                event.stopPropagation();
                onTake(true);
              }}
            >
              {t("draft.suggest.take")}
            </Button>
          </div>
        ) : null}
        {row.evidenceNote ? (
          <span>{t("draft.suggest.evidence", { note: row.evidenceNote })}</span>
        ) : null}
        <span className={styles.quote}>“{row.quote}”</span>
        {selected && row.reason ? (
          <span>{t("draft.suggest.why", { reason: row.reason })}</span>
        ) : null}
        {cares.length ? (
          <span className={styles.warn}>
            <WarningOutlined /> {cares.join("; ")}
          </span>
        ) : null}
        <div className={styles.foot}>
          <Typography.Text type="secondary">
            {t("draft.suggest.page", { page: row.page })}
          </Typography.Text>
          <Checkbox
            checked={confirmed}
            onClick={(event) => event.stopPropagation()}
            onChange={(event) => onConfirm(event.target.checked)}
            aria-label={t("draft.suggest.confirmRow", { no: row.sequence })}
          >
            {t("draft.suggest.matches")}
          </Checkbox>
        </div>
      </div>
    </div>
  );
}

/**
 * The contract's payment schedule at a glance: each instalment as wide as its share, the one
 * being checked and those confirmed marked, and what is missing from 100% left visible.
 */
function Schedule({
  rows,
  total,
  missing,
  selected,
  confirmed,
  onSelect,
}: {
  rows: MilestoneSuggestion[];
  total: string;
  /** What the shares lack of 100%, as the service worked it out: no sums here. */
  missing: string;
  selected?: number;
  confirmed: Set<number>;
  onSelect: (sequence: number) => void;
}) {
  const { t } = useTranslation("contracts");
  const { t: td } = useTranslation("domain");
  const share = (row: MilestoneSuggestion) => Number(row.paymentPercent || 0);
  // Widths only: each segment is as wide as its share (a CSS proportion, not an amount).
  const gap = Number(missing);
  return (
    <div className={styles.schedule} data-testid="milestones-suggest-schedule">
      <div className={styles.scheduleHead}>
        <Typography.Text strong>{t("draft.suggest.schedule")}</Typography.Text>
        <span>
          {t("draft.suggest.scheduleTotal", {
            total: formatDecimalString(total),
          })}
        </span>
      </div>
      <div className={styles.bar}>
        {rows.map((row) => (
          <Tooltip
            key={row.sequence}
            title={`${row.sequence}. ${milestoneLabel(row, td)}`}
          >
            <button
              type="button"
              className={[
                styles.segment,
                confirmed.has(row.sequence) ? styles.segmentDone : "",
                row.sequence === selected ? styles.segmentSelected : "",
              ].join(" ")}
              style={{ flex: `${share(row) || 2} 1 0` }}
              aria-pressed={row.sequence === selected}
              aria-label={t("draft.suggest.itemLabel", { no: row.sequence })}
              onClick={() => onSelect(row.sequence)}
            >
              <span>
                {row.paymentPercent
                  ? `${formatDecimalString(row.paymentPercent)}%`
                  : "?"}
              </span>
              <span className={styles.segmentName}>
                {milestoneLabel(row, td)}
              </span>
            </button>
          </Tooltip>
        ))}
        {gap > 0 ? (
          <div className={styles.gap} style={{ flex: `${gap} 1 0` }}>
            {t("draft.suggest.missing", {
              percent: formatDecimalString(missing),
            })}
          </div>
        ) : null}
      </div>
    </div>
  );
}

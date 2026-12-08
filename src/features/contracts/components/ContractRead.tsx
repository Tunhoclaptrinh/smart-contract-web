import "../registerLocales";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery } from "@tanstack/react-query";
import dayjs from "dayjs";
import type { TFunction } from "i18next";
import { Alert, Button, Checkbox, Flex, Modal, Space, Typography } from "antd";
import {
  FileSearchOutlined,
  PlusOutlined,
  WarningOutlined,
} from "@ant-design/icons";
import { usePermission } from "@/shared/auth/Can";
import { formatDecimalString, formatMoney } from "@/shared/lib/format";
import { formatDay } from "../lib/dates";
import type { TermsForm } from "../lib/draftForm";
import { problemOf, taxKey } from "../lib/draftForm";
import {
  matchSupplier,
  NoText,
  readContract,
  type ContractReading,
} from "../lib/suggestions";
import { PdfQuote } from "./PdfQuote";
import { getTermStandards } from "../api";
import { positionText } from "../lib/standardText";
import {
  DEFAULT_TERM_STANDARDS,
  termWarnings,
  type StandardField,
} from "../lib/standards";
import styles from "./ReadReview.module.css";
import type { MilestoneSuggestions, ReadTermGroup, ReadTerms } from "../types";

const DAY = "YYYY-MM-DD";

type Key =
  | "contractType"
  | "title"
  | "supplier"
  | "valueVnd"
  | "period"
  | "penalty"
  | "payment";

interface Row {
  key: Key;
  read: string | null;
  typed: string | null;
  quote: string | null;
  problems: ReadTerms["problems"];
  /** What taking the row sets in the form; null when there is nothing usable to take. */
  fills: Partial<TermsForm> | null;
  /** Why a row read cannot be taken as it is (a supplier the platform does not know). */
  note?: string;
}

/** The group of terms the reader rates for each row (the title is not rated). */
const GROUP_OF: Partial<Record<Key, ReadTermGroup>> = {
  contractType: "contractType",
  valueVnd: "value",
  period: "period",
  supplier: "supplier",
  penalty: "penalty",
  payment: "payment",
};

/** The rows the reader had to guess: left unticked until the drafter has checked them. */
const unsureKeys = (terms: ReadTerms): Key[] =>
  (Object.keys(GROUP_OF) as Key[]).filter((key) =>
    terms.unsure?.includes(GROUP_OF[key]!),
  );

const PROBLEM_PREFIX: Partial<Record<Key, string>> = {
  contractType: "TYPE",
  supplier: "SUPPLIER",
  valueVnd: "VALUE",
  period: "PERIOD",
  penalty: "PENALTY",
  payment: "PAYMENT",
};

/**
 * "Đọc từ file hợp đồng" on step 1: for a contract the company drafted itself, the PDF is read
 * once for what the contract itself says (its type, title, supplier, value, period, penalty and
 * payment terms) and its payment milestones, as Ironclad's Smart Import and DocuSign's Navigator
 * do: each term beside the sentence it came from and what the form holds, ticked to be taken or
 * left. Filling takes the ticked terms and the file as the contract file; the milestones wait for
 * step 2, where each one is confirmed. The signing order, the reviewer and the approval policy are
 * the buyer's own decisions: no file says them.
 */
export function ContractRead({
  current,
  typeName,
  suppliers,
  onApply,
}: {
  current: Partial<TermsForm>;
  /** The name of a contract type code. */
  typeName: (code: string) => string;
  /** The organisations the drafter may pick as supplier: the name read is matched to them. */
  suppliers: { id: string; name: string; taxCode?: string }[];
  onApply: (
    terms: Partial<TermsForm>,
    file: File,
    result: MilestoneSuggestions,
  ) => void;
}) {
  const { t, i18n } = useTranslation("contracts");
  // A contract no type fits: the administrator can add the type (in a new tab, so the draft stays).
  const canAddType = usePermission("contract-templates:create");
  const input = useRef<HTMLInputElement>(null);
  const [read, setRead] = useState<ContractReading | null>(null);
  // The term whose sentence the file beside the table shows, and the terms left out.
  const [selected, setSelected] = useState<Key>("valueVnd");
  const [left, setLeft] = useState<Key[]>([]);
  const reading = useMutation({
    // No type is sent: the service recognises it from the file, and the drafter confirms it.
    mutationFn: async (file: File) => ({
      file,
      result: await readContract(file, {}),
    }),
    onSuccess: (data) => {
      setSelected(data.result.terms.contractType ? "contractType" : "valueVnd");
      setLeft(unsureKeys(data.result.terms));
      setRead(data);
    },
  });
  const failure = reading.error
    ? reading.error instanceof NoText
      ? "NO_TEXT"
      : problemOf(reading.error).code
    : null;

  const terms = read?.result.terms;
  // The supplier's paper against the company's playbook for its type, before anything is taken
  // (Ironclad).
  const playbookType = terms?.contractType ?? current.type ?? "";
  const standards =
    useQuery({
      queryKey: ["term-standards", playbookType],
      queryFn: () => getTermStandards(playbookType || undefined),
      staleTime: 60_000,
      enabled: !!terms,
    }).data?.standards ?? DEFAULT_TERM_STANDARDS;
  const warnings = terms
    ? termWarnings(
        {
          graceDays: terms.graceDays,
          penaltyRatePct: terms.penaltyRatePct,
          maxPenaltyPct: terms.maxPenaltyPct,
          paymentTermDays: terms.paymentTermDays,
        },
        standards,
      )
    : [];
  const playbook = (fields: StandardField[]) => {
    const shown = warnings.filter((warning) => fields.includes(warning.field));
    return shown.length
      ? t("termStandards.readNote", {
          terms: shown
            .map((warning) =>
              t("termStandards.readTerm", {
                name: t(`termStandards.fields.${warning.field}`),
                verdict: t(`termStandards.verdict.${warning.verdict}`),
                standard: t(`termStandards.zone.${warning.op}.ok`, {
                  standard: positionText(
                    t,
                    i18n.language,
                    warning.field,
                    warning.standard,
                  ),
                }),
              }),
            )
            .join("; "),
        })
      : undefined;
  };
  const rows = terms
    ? rowsOf(terms, current, { t, typeName, suppliers, playbook })
    : [];
  const shown = rows.find((row) => row.key === selected);
  const unsure = terms ? unsureKeys(terms) : [];
  const count = read?.result.milestones.length ?? 0;
  const taken = rows.filter((row) => row.fills && !left.includes(row.key));
  const close = () => setRead(null);
  const apply = () => {
    if (!read) return;
    onApply(
      Object.assign({}, ...taken.map((row) => row.fills)),
      read.file,
      read.result,
    );
    close();
  };
  const toggle = (key: Key, take: boolean) =>
    setLeft((keys) => (take ? keys.filter((k) => k !== key) : [...keys, key]));

  return (
    <Space
      orientation="vertical"
      size={8}
      style={{ width: "100%", marginBottom: 16 }}
    >
      <Alert
        type="info"
        showIcon
        title={t("draft.read.hint")}
        action={
          <Button
            icon={<FileSearchOutlined />}
            loading={reading.isPending}
            onClick={() => input.current?.click()}
            data-testid="contract-read"
          >
            {t(reading.isPending ? "draft.read.reading" : "draft.read.open")}
          </Button>
        }
      />
      <input
        ref={input}
        type="file"
        accept="application/pdf,.pdf"
        hidden
        aria-label={t("draft.suggest.file")}
        data-testid="contract-read-file"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) reading.mutate(file);
        }}
      />
      {failure ? (
        <Alert
          type={failure === "MILESTONE_READER_UNAVAILABLE" ? "info" : "warning"}
          showIcon
          title={t(`draft.read.errors.${failure}`, {
            defaultValue: t("draft.read.errors.UNKNOWN"),
          })}
          data-testid="contract-read-error"
        />
      ) : null}
      <Modal
        open={read !== null}
        width="min(1320px, 96vw)"
        title={t("draft.read.title", { name: read?.file.name })}
        onCancel={close}
        footer={
          <Flex justify="space-between" align="center" gap={12} wrap>
            <Typography.Text
              type={count ? "secondary" : "warning"}
              data-testid="contract-read-milestones"
            >
              {count
                ? t("draft.read.milestones", { count })
                : t("draft.read.noMilestones")}
            </Typography.Text>
            <Space>
              <Button onClick={close}>{t("draft.suggest.cancel")}</Button>
              <Button
                type="primary"
                onClick={apply}
                data-testid="contract-read-apply"
              >
                {t("draft.read.applyCount", { count: taken.length })}
              </Button>
            </Space>
          </Flex>
        }
      >
        <Space orientation="vertical" size={12} style={{ width: "100%" }}>
          <Alert type="info" showIcon title={t("draft.read.intro")} />
          <div className={styles.split}>
            <div className={styles.doc}>
              {read && shown ? (
                <PdfQuote
                  file={read.file}
                  // The title has no sentence: it is found as it reads.
                  quote={
                    shown.quote ?? (shown.key === "title" ? shown.read : null)
                  }
                />
              ) : null}
            </div>
            <div className={styles.list} data-testid="contract-read-table">
              {rows.map((row) => (
                <div
                  key={row.key}
                  role="group"
                  tabIndex={0}
                  aria-current={row.key === selected || undefined}
                  aria-label={t(`draft.read.fields.${row.key}`)}
                  className={[
                    styles.item,
                    row.key === selected ? styles.selected : "",
                  ].join(" ")}
                  onClick={() => setSelected(row.key)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") setSelected(row.key);
                  }}
                >
                  <div className={styles.head}>
                    <span className={styles.name}>
                      {t(`draft.read.fields.${row.key}`)}
                    </span>
                    <Checkbox
                      checked={!!row.fills && !left.includes(row.key)}
                      disabled={!row.fills}
                      onClick={(event) => event.stopPropagation()}
                      onChange={(event) =>
                        toggle(row.key, event.target.checked)
                      }
                      aria-label={t("draft.read.take", {
                        field: t(`draft.read.fields.${row.key}`),
                      })}
                      data-testid={`contract-read-take-${row.key}`}
                    >
                      {t("draft.read.takeShort")}
                    </Checkbox>
                  </div>
                  <div className={styles.body}>
                    {row.read ? (
                      <span>
                        {row.typed && row.typed !== row.read ? (
                          <>
                            <span
                              className={styles.old}
                              title={t("draft.read.replaces", {
                                typed: row.typed,
                              })}
                            >
                              {row.typed}
                            </span>
                            {" → "}
                          </>
                        ) : null}
                        <span className={styles.new}>{row.read}</span>
                      </span>
                    ) : row.key === "contractType" ? (
                      <span
                        className={styles.warn}
                        data-testid="contract-read-type-missing"
                      >
                        <WarningOutlined /> {t("draft.read.typeMissing.title")}
                      </span>
                    ) : (
                      <span className={styles.warn}>
                        <WarningOutlined /> {t("draft.read.notFound")}
                      </span>
                    )}
                    {row.read && unsure.includes(row.key) ? (
                      <span
                        className={styles.warn}
                        data-testid={`contract-read-unsure-${row.key}`}
                      >
                        <WarningOutlined /> {t("draft.read.unsure")}
                      </span>
                    ) : null}
                    {row.note ? (
                      <span className={styles.warn}>
                        <WarningOutlined /> {row.note}
                      </span>
                    ) : null}
                    {row.quote ? (
                      <span className={styles.quote}>“{row.quote}”</span>
                    ) : null}
                    {row.problems.length ? (
                      <span className={styles.warn}>
                        <WarningOutlined />{" "}
                        {row.problems
                          .map((problem) => t(`draft.read.problems.${problem}`))
                          .join("; ")}
                      </span>
                    ) : null}
                    {row.key === "contractType" && !row.read ? (
                      <>
                        <Typography.Text type="secondary">
                          {t(
                            canAddType
                              ? "draft.read.typeMissing.admin"
                              : "draft.read.typeMissing.drafter",
                          )}
                        </Typography.Text>
                        {canAddType ? (
                          <span>
                            <Button
                              size="small"
                              icon={<PlusOutlined />}
                              href="/platform/contract-types"
                              target="_blank"
                              rel="noopener"
                              onClick={(event) => event.stopPropagation()}
                              data-testid="contract-read-add-type"
                            >
                              {t("draft.read.typeMissing.add")}
                            </Button>
                          </span>
                        ) : null}
                      </>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Space>
      </Modal>
    </Space>
  );
}

/**
 * The rows of the review, in the form's order: what the file says, what the form holds, the
 * sentence it came from and what taking it fills in.
 */
function rowsOf(
  terms: ReadTerms,
  current: Partial<TermsForm>,
  {
    t,
    typeName,
    suppliers,
    playbook = () => undefined,
  }: {
    t: TFunction<"contracts">;
    typeName: (code: string) => string;
    suppliers: { id: string; name: string; taxCode?: string }[];
    /** Where the terms read miss the company's standard terms, as a sentence. */
    playbook?: (fields: StandardField[]) => string | undefined;
  },
): Row[] {
  const problems = (key: Key) =>
    terms.problems.filter((p) => p.startsWith(`${PROBLEM_PREFIX[key]}_`));
  const percent = (value?: string | null) =>
    // "0,10%" reads "0,1%": trailing zeros after the comma are dropped.
    value
      ? `${formatDecimalString(value).replace(/,(\d*?)0+$/, (_, kept: string) => (kept ? `,${kept}` : ""))}%`
      : null;
  // Parts of one term, as a sentence: its first letter capitalised.
  const join = (...parts: (string | null | false | undefined)[]) => {
    const text = parts.filter(Boolean).join(" · ");
    return text ? text.charAt(0).toUpperCase() + text.slice(1) : null;
  };
  const period = (from?: string | null, to?: string | null) =>
    from && to ? `${formatDay(from)} – ${formatDay(to)}` : null;
  const [start, end] = current.period ?? [];

  // The tax code names one company for sure; the name is matched only when it gives none.
  const readTax = taxKey(terms.supplierTaxCode);
  const supplierId =
    (readTax && suppliers.find((row) => taxKey(row.taxCode) === readTax)?.id) ||
    matchSupplier(terms.supplierName ?? null, suppliers);
  // A supplier with no account: kept by name and tax code until it registers.
  const pendingFill: Partial<TermsForm> | null =
    !supplierId && terms.supplierName
      ? {
          supplierId: "",
          pendingSupplier: {
            name: terms.supplierName,
            taxCode: terms.supplierTaxCode ?? "",
          },
        }
      : null;
  const supplierOf = (id?: string) =>
    suppliers.find((row) => row.id === id)?.name ?? null;
  const penalty = (
    grace?: number | null,
    rate?: string | null,
    cap?: string | null,
  ) =>
    join(
      grace != null && t("draft.read.values.grace", { count: grace }),
      rate && t("draft.read.values.rate", { rate: percent(rate) }),
      cap && t("draft.read.values.cap", { cap: percent(cap) }),
    );
  const payment = (days?: number | null, rate?: string | null) =>
    join(
      days != null && t("draft.read.values.days", { count: days }),
      rate && t("draft.read.values.interest", { rate: percent(rate) }),
    );
  const readPenalty = {
    ...(terms.graceDays != null && { graceDays: terms.graceDays }),
    ...(terms.penaltyRatePct && { penaltyRatePct: terms.penaltyRatePct }),
    ...(terms.maxPenaltyPct && { maxPenaltyPct: terms.maxPenaltyPct }),
  };
  const readPayment = {
    ...(terms.paymentTermDays != null && {
      paymentTerms: true,
      paymentTermDays: terms.paymentTermDays,
    }),
    ...(terms.latePaymentRatePct && {
      latePaymentRatePct: terms.latePaymentRatePct,
    }),
  };
  const filled = (fills: Partial<TermsForm>) =>
    Object.keys(fills).length ? fills : null;

  return [
    {
      key: "contractType",
      read: terms.contractType ? typeName(terms.contractType) : null,
      typed: current.type ? typeName(current.type) : null,
      quote: terms.contractTypeQuote ?? null,
      problems: problems("contractType"),
      // Another type starts from its own default milestone template.
      fills: terms.contractType
        ? {
            type: terms.contractType,
            ...(terms.contractType !== current.type && {
              workflowId: undefined,
            }),
          }
        : null,
    },
    {
      key: "title",
      read: terms.title,
      typed: current.title?.trim() || null,
      quote: null,
      problems: [],
      fills: terms.title ? { title: terms.title } : null,
    },
    {
      key: "supplier",
      read: terms.supplierName
        ? join(
            supplierOf(supplierId ?? undefined) ?? terms.supplierName,
            terms.supplierTaxCode &&
              t("draft.read.values.taxCode", { code: terms.supplierTaxCode }),
          )
        : null,
      typed:
        supplierOf(current.supplierId) ??
        (current.pendingSupplier?.name.trim() || null),
      quote: terms.supplierQuote ?? null,
      problems: problems("supplier"),
      fills: supplierId
        ? { supplierId, pendingSupplier: undefined }
        : pendingFill,
      note: pendingFill ? t("draft.read.supplierUnknown") : undefined,
    },
    {
      key: "valueVnd",
      read: terms.valueVnd && formatMoney(terms.valueVnd),
      typed: current.valueVnd ? formatMoney(current.valueVnd) : null,
      quote: terms.valueQuote,
      problems: problems("valueVnd"),
      fills: terms.valueVnd ? { valueVnd: terms.valueVnd } : null,
    },
    {
      key: "period",
      read: period(terms.startDate, terms.endDate),
      typed: period(start?.format(DAY), end?.format(DAY)),
      quote: terms.periodQuote,
      problems: problems("period"),
      fills:
        terms.startDate && terms.endDate
          ? { period: [dayjs(terms.startDate), dayjs(terms.endDate)] }
          : null,
    },
    {
      key: "penalty",
      read: penalty(terms.graceDays, terms.penaltyRatePct, terms.maxPenaltyPct),
      typed: penalty(
        current.graceDays,
        current.penaltyRatePct,
        current.maxPenaltyPct,
      ),
      quote: terms.penaltyQuote ?? null,
      problems: problems("penalty"),
      fills: filled(readPenalty),
      note: playbook(["graceDays", "penaltyRatePct", "maxPenaltyPct"]),
    },
    {
      key: "payment",
      read: payment(terms.paymentTermDays, terms.latePaymentRatePct),
      typed: payment(current.paymentTermDays, current.latePaymentRatePct),
      quote: terms.paymentQuote ?? null,
      problems: problems("payment"),
      fills: filled(readPayment),
      note: playbook(["paymentTermDays"]),
    },
  ];
}

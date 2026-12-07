import "../registerLocales";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Tag } from "antd";
import { formatDecimalString } from "@/shared/lib/format";
import { formatDay } from "../lib/dates";
import type { ContractType } from "../types";
import styles from "./ContractPreview.module.css";
import { fillDocumentBody } from "../lib/uploadDraft";

/** What the preview reads from the form or the saved contract; every field may still be empty. */
export interface PreviewTerms {
  code?: string;
  title?: string;
  type?: ContractType;
  buyer?: string;
  supplier?: string;
  valueVnd?: string;
  startDate?: string;
  endDate?: string;
  graceDays?: number | null;
  penaltyRatePct?: string;
  maxPenaltyPct?: string;
  paymentTermDays?: number | null;
  latePaymentRatePct?: string | null;
  /** The contract's own text (CodeCash "Nội dung riêng"), its variables filled in. */
  documentBody?: string;
}

/**
 * The contract as a page of paper, filled as the drafter types (as the CodeCash upload screen
 * showed the generated document beside the form). Illustrative only: the binding document is the
 * one signing seals; a blank field shows as dots, the way a printed form leaves it open.
 */
export function ContractPreview({ terms }: { terms: PreviewTerms }) {
  const { t } = useTranslation("contracts");
  const { t: td } = useTranslation("domain");
  const blank = <span className={styles.blank}>……</span>;
  const or = (value: ReactNode | undefined | null | false) =>
    value === undefined || value === null || value === "" || value === false
      ? blank
      : value;
  const pct = (value?: string | null) => (value ? `${value}%` : undefined);
  const rows: [string, ReactNode][] = [
    [
      t("preview.rows.value"),
      or(
        terms.valueVnd &&
          t("preview.vnd", { value: formatDecimalString(terms.valueVnd) }),
      ),
    ],
    [
      t("preview.rows.start"),
      or(terms.startDate && formatDay(terms.startDate)),
    ],
    [t("preview.rows.end"), or(terms.endDate && formatDay(terms.endDate))],
    [
      t("preview.rows.grace"),
      or(
        terms.graceDays !== undefined &&
          terms.graceDays !== null &&
          t("preview.days", { count: terms.graceDays }),
      ),
    ],
    [t("preview.rows.penalty"), or(pct(terms.penaltyRatePct))],
    [t("preview.rows.cap"), or(pct(terms.maxPenaltyPct))],
    [
      t("preview.rows.payment"),
      terms.paymentTermDays
        ? t("preview.payment", {
            days: terms.paymentTermDays,
            rate: terms.latePaymentRatePct ?? "",
          })
        : t("preview.noPayment"),
    ],
  ];

  return (
    <div className={styles.frame} data-testid="contract-preview">
      <div className={styles.bar}>
        <span>{t("preview.title")}</span>
        <Tag bordered={false}>{t("preview.illustrative")}</Tag>
      </div>
      <article className={styles.paper} aria-label={t("preview.title")}>
        <p className={styles.nation}>{t("preview.nation")}</p>
        <p className={styles.motto}>{t("preview.motto")}</p>
        <h2 className={styles.heading}>
          {terms.type
            ? t("preview.heading", {
                type: td(`contractType.${terms.type}`).toLocaleUpperCase(),
              })
            : t("preview.headingAny")}
        </h2>
        <p className={styles.number}>
          {t("preview.number")}{" "}
          {terms.code ?? (
            <span className={styles.blank}>{t("preview.codeLater")}</span>
          )}
        </p>
        {terms.title ? <p className={styles.subject}>{terms.title}</p> : null}
        <div className={styles.grounds}>
          <p>{t("preview.grounds.civil")}</p>
          <p>{t("preview.grounds.commercial")}</p>
          <p>{t("preview.grounds.needs")}</p>
        </div>
        <p>
          <strong>{t("preview.buyer")}</strong> {or(terms.buyer)}
        </p>
        <p>
          <strong>{t("preview.supplier")}</strong> {or(terms.supplier)}
        </p>
        <p className={styles.agree}>{t("preview.agree")}</p>
        <table className={styles.table}>
          <tbody>
            {rows.map(([label, value]) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                <td>{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className={styles.article}>{t("preview.article1")}</p>
        <p>{t("preview.article1Body")}</p>
        <p className={styles.article}>{t("preview.article2")}</p>
        <p>
          {t("preview.article2Body", {
            grace: terms.graceDays ?? "……",
            rate: terms.penaltyRatePct ?? "……",
            cap: terms.maxPenaltyPct ?? "……",
          })}
        </p>
        {terms.documentBody?.trim() ? (
          <>
            <p className={styles.article}>{t("preview.ownTerms")}</p>
            <p
              style={{ whiteSpace: "pre-line" }}
              data-testid="preview-own-terms"
            >
              {fillDocumentBody(terms.documentBody, {
                title: terms.title,
                buyer: terms.buyer,
                supplier: terms.supplier,
                valueVnd: terms.valueVnd
                  ? t("preview.vnd", {
                      value: formatDecimalString(terms.valueVnd),
                    })
                  : undefined,
                startDate: terms.startDate && formatDay(terms.startDate),
                endDate: terms.endDate && formatDay(terms.endDate),
              })}
            </p>
          </>
        ) : null}
      </article>
    </div>
  );
}

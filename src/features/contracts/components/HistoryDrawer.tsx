import "../registerLocales";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { Drawer, Empty, Skeleton, Tag, Timeline, Typography } from "antd";
import { formatDateTime, formatMoney } from "@/shared/lib/format";
import { PageState } from "@/shared/ui/PageState";
import { getHistory, type HistoryChange, type HistoryKind } from "../api";
import { positionText } from "../lib/standardText";
import type { TermStandard } from "../lib/standards";
import styles from "./HistoryDrawer.module.css";

/** The row whose history is shown. */
export interface HistoryTarget {
  kind: HistoryKind;
  id: string;
  /** Its name, for the drawer's title. */
  name: string;
}

const isTier = (
  item: unknown,
): item is { aboveVnd: string; policies: string[] } =>
  typeof item === "object" &&
  item !== null &&
  "aboveVnd" in item &&
  Array.isArray((item as { policies?: unknown }).policies);

const isStandard = (item: unknown): item is TermStandard =>
  typeof item === "object" &&
  item !== null &&
  "field" in item &&
  "standard" in item;

/** Long text (a contract body) is cut, so one change does not fill the drawer. */
const MAX_TEXT = 140;

/**
 * Who changed a template or catalogue row, when, and which fields (contract service,
 * `GET …/{id}/history`, read from the sealed audit log), newest first.
 */
export function HistoryDrawer({
  target,
  onClose,
}: {
  target?: HistoryTarget;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation("contracts");
  const { t: td } = useTranslation("domain");
  const history = useQuery({
    queryKey: ["catalog-history", target?.kind, target?.id],
    queryFn: () => getHistory(target!.kind, target!.id),
    enabled: !!target,
  });

  const fieldName = (field: string) =>
    i18n.exists(`contracts:history.fields.${field}`)
      ? t(`history.fields.${field}`)
      : field;
  const value = (raw: unknown): string => {
    if (raw === null || raw === undefined || raw === "")
      return t("history.empty");
    if (typeof raw === "boolean") return t(raw ? "history.yes" : "history.no");
    // Approval tiers read as "Above 1,000,000,000 đ: policy, policy".
    if (Array.isArray(raw) && raw.every(isTier))
      return raw
        .map(
          (tier) =>
            `${t("approvalTiers.above")} ${formatMoney(tier.aboveVnd)}: ${tier.policies
              .map((policy) => td(`policy.${policy}`))
              .join(", ")}`,
        )
        .join("; ");
    // Standard terms read as "Late penalty per day: 0.10 % (accepted 0.05 %)".
    if (Array.isArray(raw) && raw.every(isStandard))
      return raw
        .map((row) => {
          const name = t(`termStandards.fields.${row.field}`);
          const standard = positionText(
            t,
            i18n.language,
            row.field,
            row.standard,
          );
          return row.fallback
            ? t("termStandards.historyRow", {
                name,
                standard,
                fallback: positionText(
                  t,
                  i18n.language,
                  row.field,
                  row.fallback,
                ),
              })
            : `${name}: ${standard}`;
        })
        .join("; ");
    if (Array.isArray(raw))
      return raw.every((item) => typeof item !== "object")
        ? raw.join(", ") || t("history.empty")
        : t("history.items", { count: raw.length });
    if (typeof raw === "object") return t("history.changed");
    const text = String(raw);
    return text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}…` : text;
  };
  const change = (row: HistoryChange) => (
    <li key={row.field} className={styles.change}>
      <span className={styles.field}>{fieldName(row.field)}</span>
      <span className={styles.before}>{value(row.before)}</span>
      <span aria-hidden>→</span>
      <span className={styles.after}>{value(row.after)}</span>
    </li>
  );

  const entries = history.data?.entries ?? [];
  return (
    <Drawer
      open={!!target}
      width={560}
      onClose={onClose}
      title={target ? t("history.title", { name: target.name }) : null}
      data-testid="history-drawer"
    >
      {history.isError ? (
        <PageState kind="error" onRetry={() => void history.refetch()} />
      ) : history.isPending ? (
        <Skeleton active />
      ) : !entries.length ? (
        <Empty description={t("history.none")} />
      ) : (
        <Timeline
          items={entries.map((entry, index) => ({
            key: `${entry.at}-${index}`,
            color: entry.action === "CREATE" ? "green" : "blue",
            children: (
              <div data-testid="history-entry">
                <div className={styles.head}>
                  <Tag>
                    {t(`history.action.${entry.action}`, {
                      defaultValue: t("history.action.SYSTEM_WRITE"),
                    })}
                  </Tag>
                  <Typography.Text strong>{entry.actorName}</Typography.Text>
                  <Typography.Text type="secondary">
                    {formatDateTime(entry.at)}
                  </Typography.Text>
                </div>
                {entry.changes === null ? (
                  <Typography.Text type="secondary">
                    {t("history.noDetail")}
                  </Typography.Text>
                ) : entry.changes.length ? (
                  <ul className={styles.changes}>
                    {entry.changes.map(change)}
                  </ul>
                ) : (
                  <Typography.Text type="secondary">
                    {t("history.nothing")}
                  </Typography.Text>
                )}
              </div>
            ),
          }))}
        />
      )}
    </Drawer>
  );
}

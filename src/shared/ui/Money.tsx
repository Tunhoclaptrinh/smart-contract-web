import { Tooltip } from "antd";
import { useTranslation } from "react-i18next";
import { millionToVnd, type MoneyFormatContext } from "@scw/contracts";
import { formatMoney } from "../lib/format";
import styles from "./Money.module.css";

export interface MoneyProps {
  value: string | bigint | null | undefined;
  /** Display context: `"compact"` for tables/summary tiles, `"full"` for details/evidence, `"million"` for million-unit labels. */
  context?: MoneyFormatContext;
  /** Set true when the incoming string is expressed in millions (e.g. legacy alerts/fixtures). */
  fromMillion?: boolean;
  /** Shown when value is null, undefined, or empty. */
  fallback?: string;
  className?: string;
  "data-testid"?: string;
}

/**
 * Formats a canonical whole-VND integer string/bigint in the requested display context (`full`,
 * `compact`, or `million`), while always keeping the full VND figure in the hover tooltip and
 * accessible label.
 */
export function Money({
  value,
  context = "compact",
  fromMillion = false,
  fallback = "—",
  className,
  "data-testid": testId = "money-value",
}: MoneyProps) {
  useTranslation("common");
  if (value === null || value === undefined || value === "") {
    return (
      <span className={className} data-testid={testId}>
        {fallback}
      </span>
    );
  }

  let normalized: string | bigint = value;
  if (fromMillion && typeof value === "string") {
    try {
      normalized = millionToVnd(value);
    } catch {
      normalized = value;
    }
  }

  const display = formatMoney(normalized, context) || fallback;
  const full = formatMoney(normalized, "full");
  const content = (
    <span
      className={className ? `${styles.value} ${className}` : styles.value}
      aria-label={full || display}
      data-testid={testId}
    >
      {display}
    </span>
  );

  return full ? <Tooltip title={full}>{content}</Tooltip> : content;
}

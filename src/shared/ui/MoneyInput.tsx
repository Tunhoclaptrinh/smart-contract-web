import {
  useId,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
} from "react";
import { Input, Typography } from "antd";
import { useTranslation } from "react-i18next";
import { MAX_CONTRACT_VND, compareVnd, tryParseVnd } from "@scw/contracts";
import { formatMoney } from "../lib/format";
import styles from "./MoneyInput.module.css";

type RejectReason = "negative" | "decimal" | "max" | null;

export interface MoneyInputProps {
  /** Canonical whole-VND integer string (`""` when empty). */
  value?: string | null;
  onChange?: (value: string) => void;
  /** Inclusive upper bound in whole VND (defaults to `MAX_CONTRACT_VND`). */
  maxVnd?: string;
  id?: string;
  disabled?: boolean;
  placeholder?: string;
  "aria-label"?: string;
  "data-testid"?: string;
}

function formatGroupedDigits(raw: string, locale: string): string {
  const parsed = tryParseVnd(raw);
  if (parsed === null) return "";
  return new Intl.NumberFormat(locale).format(parsed);
}

function normalizeDigits(rawDigits: string): string {
  if (!rawDigits) return "";
  return rawDigits.replace(/^0+(?=\d)/, "");
}

/**
 * Integer VND input with live thousands grouping, "= 1 tỷ đồng" compact equivalence hint,
 * strict blocking of decimals/negatives, and `MAX_CONTRACT_VND` enforcement.
 */
export function MoneyInput({
  value,
  onChange,
  maxVnd = MAX_CONTRACT_VND,
  id,
  disabled,
  placeholder,
  "aria-label": ariaLabel,
  "data-testid": testId = "money-input",
}: MoneyInputProps) {
  const { t, i18n } = useTranslation("common");
  const hintId = useId();
  const [internalValue, setInternalValue] = useState("");
  const [rejectReason, setRejectReason] = useState<RejectReason>(null);

  const rawValue = value !== undefined ? (value ?? "") : internalValue;
  const intlLocale = i18n.language?.toLowerCase().startsWith("en")
    ? "en-US"
    : "vi-VN";
  const displayValue = formatGroupedDigits(rawValue, intlLocale);

  const commitValue = (next: string) => {
    if (value === undefined) setInternalValue(next);
    onChange?.(next);
  };

  const applyDigits = (digitsRaw: string) => {
    const normalized = normalizeDigits(digitsRaw);
    if (!normalized) {
      setRejectReason(null);
      commitValue("");
      return;
    }
    if (compareVnd(normalized, maxVnd) > 0) {
      setRejectReason("max");
      return;
    }
    setRejectReason(null);
    commitValue(normalized);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === "-") {
      event.preventDefault();
      setRejectReason("negative");
      return;
    }
    if (event.key === "." || event.key === ",") {
      event.preventDefault();
      setRejectReason("decimal");
      return;
    }
    if (event.key.length === 1 && !/^\d$/.test(event.key)) {
      event.preventDefault();
    }
  };

  const handlePaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const pasted = event.clipboardData.getData("text");
    if (!pasted) return;
    event.preventDefault();

    if (pasted.includes("-")) {
      setRejectReason("negative");
      return;
    }
    const cleaned = pasted
      .trim()
      .replace(/(?:₫|VND|đ)$/i, "")
      .trim();
    const compactText = cleaned.replace(/\s+/g, "");
    const hasSeparator = /[.,]/.test(compactText);
    const isGroupedInt = /^\d{1,3}(?:[.,]\d{3})+$/.test(compactText);
    if (hasSeparator && !isGroupedInt) {
      setRejectReason("decimal");
      return;
    }
    const digits = compactText.replace(/\D/g, "");
    if (!digits) return;
    applyDigits(digits);
  };

  const parsed = tryParseVnd(rawValue);
  const compactHint = parsed !== null ? formatMoney(parsed, "compact") : "";
  const equivalentText = compactHint
    ? compactHint.includes("₫") || i18n.language?.toLowerCase().startsWith("en")
      ? `= ${compactHint}`
      : t("money.input.equivalent", { compact: compactHint })
    : "";

  const errorText =
    rejectReason === "negative"
      ? t("money.input.negativeBlocked")
      : rejectReason === "decimal"
        ? t("money.input.decimalBlocked")
        : rejectReason === "max"
          ? t("money.input.maxExceeded", {
              max: formatMoney(maxVnd, "compact"),
            })
          : "";

  return (
    <div className={styles.container}>
      <Input
        id={id}
        disabled={disabled}
        value={displayValue}
        inputMode="numeric"
        suffix="₫"
        placeholder={placeholder ?? t("money.input.placeholder")}
        aria-label={ariaLabel}
        aria-describedby={hintId}
        status={rejectReason ? "error" : undefined}
        className={styles.input}
        data-testid={testId}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
        onChange={(event) => {
          const raw = event.target.value;
          if (raw.includes("-")) {
            setRejectReason("negative");
            return;
          }
          const digits = raw.replace(/\D/g, "");
          applyDigits(digits);
        }}
      />
      <Typography.Text
        id={hintId}
        type={errorText ? "danger" : "secondary"}
        className={styles.hint}
        data-testid={`${testId}-hint`}
      >
        {errorText || equivalentText}
      </Typography.Text>
    </div>
  );
}

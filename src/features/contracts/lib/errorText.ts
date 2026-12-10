import "../registerLocales";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";

/**
 * The message of a business code from the contract service (`errors.<CODE>`), or null for no
 * code. A code the screen has no text for reads as a generic invalid value.
 */
export function useErrorText() {
  const { t } = useTranslation("contracts");
  return useCallback(
    (code: string | undefined | null) =>
      code ? t(`errors.${code}`, { defaultValue: t("errors.INVALID") }) : null,
    [t],
  );
}

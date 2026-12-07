import "../registerLocales";
import { useTranslation } from "react-i18next";
import { Alert, Typography } from "antd";
import { ToneTag } from "@/shared/ui/ToneTag";
import { positionText } from "../lib/standardText";
import type { TermWarning } from "../lib/standards";
import type { Contract } from "../types";

/**
 * The terms of a contract that miss the buyer company's standard terms (the service's
 * `termWarnings`, sent to the buyer only), as Ironclad and Harvey flag clauses against a playbook:
 * each with its verdict, what the contract says, what the company wants and its guidance.
 */
export function TermWarnings({
  contract,
}: {
  contract: Pick<Contract, "termWarnings">;
}) {
  const { t, i18n } = useTranslation("contracts");
  const warnings = contract.termWarnings;
  if (!warnings?.length) return null;
  const shown = (warning: TermWarning, value: string) =>
    positionText(t, i18n.language, warning.field, value);
  return (
    <Alert
      type="warning"
      showIcon
      data-testid="term-warnings"
      title={t("termStandards.reviewTitle", { count: warnings.length })}
      description={
        <>
          <ul style={{ margin: 0, paddingInlineStart: 0, listStyle: "none" }}>
            {warnings.map((warning) => (
              <li
                key={warning.field}
                style={{ marginTop: 4 }}
                data-testid="term-warning"
              >
                <ToneTag
                  tone={
                    warning.verdict === "UNACCEPTABLE" ? "danger" : "warning"
                  }
                >
                  {t(`termStandards.verdict.${warning.verdict}`)}
                </ToneTag>
                {t("termStandards.reviewRow", {
                  name: t(`termStandards.fields.${warning.field}`),
                  actual: shown(warning, warning.actual),
                  standard: t(`termStandards.zone.${warning.op}.ok`, {
                    standard: shown(warning, warning.standard),
                  }),
                })}
                {warning.fallback
                  ? ` ${t("termStandards.reviewFallback", {
                      fallback: t(
                        `termStandards.zone.${warning.op}.okFallback`,
                        { fallback: shown(warning, warning.fallback) },
                      ),
                    })}`
                  : ""}
                {warning.note ? (
                  <Typography.Text
                    type="secondary"
                    style={{ display: "block", marginInlineStart: 4 }}
                  >
                    {warning.note}
                  </Typography.Text>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      }
    />
  );
}

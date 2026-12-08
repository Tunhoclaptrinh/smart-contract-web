import "../registerLocales";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getApprovalTiers, getTermStandards } from "../api";
import { useTranslation } from "react-i18next";
import {
  DEFAULT_APPROVAL_TIERS,
  DEMO_TERMS,
  termProblems,
  tierOf,
  type ApprovalTier,
  type TermsForm,
} from "../lib/draftForm";
import { useErrorText } from "../lib/errorText";
import { positionText } from "../lib/standardText";
import {
  DEFAULT_TERM_STANDARDS,
  STANDARD_FIELDS,
  termWarnings,
  type TermWarning,
} from "../lib/standards";
import { Button } from "antd";
import type { ContractTemplate, PendingSupplier } from "../types";

/** The fields a drafter must fill before the terms are checked (CodeCash `required`). */
const REQUIRED: (keyof TermsForm)[] = [
  "templateId",
  "type",
  "title",
  "supplierId",
  "valueVnd",
  "period",
  "approvalPolicy",
  "graceDays",
  "penaltyRatePct",
  "maxPenaltyPct",
];

/**
 * The terms part of CodeCash's `useContractUploadForm`: the form state as a value with `set`,
 * per-field `feedback` (the shared rules once the drafter tried to continue or touched the field,
 * the service's refusal always), the placeholders, the sample fill and continuing. The rules are
 * the BTL's (`termProblems`, the service checks them again, BR-A05, P1, P2).
 */
export function useTermsForm({
  initial,
  templates,
  problems,
  tiers: draftTiers,
  onChange,
  onSubmit,
}: {
  initial: Partial<TermsForm>;
  templates: ContractTemplate[];
  /** Fields the service refused, by form field (`fieldProblems`). */
  problems: Record<string, string>;
  /** The tiers a saved draft started with (the service checks it against them). */
  tiers?: ApprovalTier[] | null;
  onChange?: (values: TermsForm) => void;
  onSubmit: (values: TermsForm) => void;
}) {
  const { t, i18n } = useTranslation("contracts");
  const errorText = useErrorText();
  const [value, setValue] = useState<TermsForm>(initial as TermsForm);
  const [touched, setTouched] = useState(false);
  const [dirty, setDirty] = useState<Record<string, boolean>>({});
  const [titleError, setTitleError] = useState(false);
  // The administrator's approval tiers; the defaults until they arrive (the service decides).
  const companyTiers = useQuery({
    queryKey: ["approval-tiers"],
    queryFn: getApprovalTiers,
    staleTime: 60_000,
    enabled: !draftTiers,
  }).data?.tiers;
  const tiers = draftTiers ?? companyTiers ?? DEFAULT_APPROVAL_TIERS;
  // The company's standard terms for the type chosen: a term below them is flagged, never refused.
  const playbookType = value.type ?? "";
  const standards =
    useQuery({
      queryKey: ["term-standards", playbookType],
      queryFn: () => getTermStandards(playbookType || undefined),
      placeholderData: (previous) => previous,
      staleTime: 60_000,
    }).data?.standards ?? DEFAULT_TERM_STANDARDS;

  const update = (next: TermsForm) => {
    setValue(next);
    onChange?.(next);
  };
  const set = <K extends keyof TermsForm>(key: K, next: TermsForm[K]) => {
    setDirty((current) => ({ ...current, [key]: true }));
    update({
      ...value,
      [key]: next,
      // CodeCash had no switch: a payment term given is the late payment terms on (P2).
      ...(key === "paymentTermDays" ? { paymentTerms: next != null } : {}),
      // Milestone templates belong to a type: another type starts from its default.
      ...(key === "type" && next !== value.type
        ? { workflowId: undefined }
        : {}),
    });
  };

  // A supplier with no account takes the place of the company (its own fields are checked).
  const required = value.pendingSupplier
    ? REQUIRED.filter((key) => key !== "supplierId")
    : REQUIRED;
  const missing = required.filter((key) => {
    const field = value[key];
    return key === "period"
      ? !value.period?.[0] || !value.period?.[1]
      : field === undefined || field === null || String(field).trim() === "";
  });
  const local: Record<string, string> = missing.length
    ? Object.fromEntries(missing.map((key) => [key, "REQUIRED"]))
    : termProblems(value, tiers);
  const warnings = termWarnings(
    {
      graceDays: value.graceDays,
      penaltyRatePct: value.penaltyRatePct,
      maxPenaltyPct: value.maxPenaltyPct,
      paymentTermDays: value.paymentTermDays,
    },
    standards,
  );
  /**
   * What the playbook says of a term the drafter typed (Ironclad: flagged next to the clause), its
   * guidance, and a way to take the standard position at once.
   */
  const warningHelp = (warning: TermWarning) => (
    <span data-testid={`term-help-${warning.field}`}>
      {t(`termStandards.warning.${warning.verdict}`, {
        standard: t(`termStandards.zone.${warning.op}.ok`, {
          standard: positionText(
            t,
            i18n.language,
            warning.field,
            warning.standard,
          ),
        }),
      })}{" "}
      <Button
        type="link"
        size="small"
        style={{ padding: 0, height: "auto" }}
        onClick={() =>
          set(
            warning.field,
            (STANDARD_FIELDS[warning.field].kind === "days"
              ? Number(warning.standard)
              : warning.standard) as never,
          )
        }
        data-testid={`term-use-standard-${warning.field}`}
      >
        {t("termStandards.useStandard")}
      </Button>
      {warning.note ? (
        <span style={{ display: "block" }}>{warning.note}</span>
      ) : null}
    </span>
  );
  const feedback = (key: string) => {
    // The two dates are one period for the rules and the service (`formField`).
    const field = key === "startDate" || key === "endDate" ? "period" : key;
    const code =
      problems[field] ??
      ((touched ||
        dirty[field] ||
        // A value raised above the two-approver line marks the policy at once.
        (field === "approvalPolicy" && dirty.valueVnd)) &&
      local[field]
        ? local[field]
        : undefined);
    if (!code) {
      const warning = warnings.find((item) => item.field === key);
      if (warning)
        return {
          validateStatus: "warning" as const,
          help: warningHelp(warning),
        };
    }
    return {
      validateStatus: code ? ("error" as const) : undefined,
      help: code
        ? code === "REQUIRED"
          ? t("errors.REQUIRED")
          : errorText(code)
        : undefined,
    };
  };
  const placeholder = (key: string) =>
    t(`contractUpload.form.placeholders.${key}`);

  const changeSupplier = (supplierId: string) => set("supplierId", supplierId);
  /**
   * A supplier with no account yet: typed by hand, or what the contract file named. Picking a
   * company again (`pickCompany`) drops it.
   */
  const changePending = (patch: Partial<PendingSupplier>) => {
    setDirty((current) => ({
      ...current,
      ...Object.fromEntries(
        Object.keys(patch).map((key) => [
          `pending${key.charAt(0).toUpperCase()}${key.slice(1)}`,
          true,
        ]),
      ),
    }));
    update({
      ...value,
      supplierId: "",
      pendingSupplier: {
        ...(value.pendingSupplier ?? { name: "", taxCode: "", email: "" }),
        ...patch,
      },
    });
  };
  const pickCompany = (supplierId = "") =>
    update({ ...value, supplierId, pendingSupplier: undefined });
  /**
   * A template sets the type, the default terms (CodeCash `applyPreset`) and, when it names one,
   * the milestone schedule.
   */
  const pickTemplate = (id: string) => {
    const template = templates.find((item) => item.id === id);
    setDirty((current) => ({ ...current, templateId: true }));
    update({
      ...value,
      templateId: id,
      ...(template && {
        type: template.contractType,
        // The template's own milestone schedule; another type starts from its default.
        ...(template.workflowId
          ? { workflowId: template.workflowId }
          : template.contractType !== value.type && { workflowId: undefined }),
        approvalPolicy: template.approvalPolicy,
        graceDays: template.graceDays,
        penaltyRatePct: template.penaltyRatePct,
        maxPenaltyPct: template.maxPenaltyPct,
      }),
    });
  };
  /** Demo data fills only what is still empty and never saves (DemoFillButton). */
  const fillAll = (supplierId?: string) => {
    const demo: Partial<TermsForm> = {
      ...DEMO_TERMS(t("draft.terms.demoTitle")),
      ...(supplierId && { supplierId }),
    };
    const next = { ...value };
    for (const [key, filler] of Object.entries(demo) as [
      keyof TermsForm,
      TermsForm[keyof TermsForm],
    ][]) {
      const current = next[key];
      if (current === undefined || current === null || current === "")
        (next as Record<string, unknown>)[key] = filler;
    }
    update(next);
  };
  /** Terms read from the contract file, as the drafter confirmed them: they replace what is typed. */
  const fillFrom = (read: Partial<TermsForm>) => {
    setDirty((current) => ({
      ...current,
      ...Object.fromEntries(Object.keys(read).map((key) => [key, true])),
    }));
    update({ ...value, ...read });
  };
  const onContinue = () => {
    setTouched(true);
    if (!value.title?.trim()) setTitleError(true);
    if (Object.keys(local).length === 0) onSubmit(value);
  };

  return {
    value,
    set,
    /** The approval tier of the value typed: the policies it may choose. */
    tier: tierOf(value.valueVnd, tiers),
    /** Terms below the company's standard terms (a warning to the buyer). */
    warnings,
    feedback,
    placeholder,
    titleError,
    setTitleError,
    changeSupplier,
    changePending,
    pickCompany,
    pickTemplate,
    fillAll,
    fillFrom,
    onContinue,
  };
}

export type TermsFormState = ReturnType<typeof useTermsForm>;

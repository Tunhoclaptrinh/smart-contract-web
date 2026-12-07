import "../registerLocales";
/** A share as hundredths ("12.5" → 1250); anything else counts as 0. */
const hundredths = (value: unknown) => {
  const match = /^(\d{1,3})(?:[.,](\d{1,2}))?$/.exec(
    String(value ?? "").trim(),
  );
  return match
    ? Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"))
    : 0;
};

/**
 * The running total of a milestone template's shares, "100.00" style, shown while the
 * administrator types; the service checks it again (PAYMENT_PERCENT_TOTAL).
 */
export function stagesTotal(stages: { paymentPercent?: string }[]): string {
  const total = stages.reduce(
    (sum, stage) => sum + hundredths(stage?.paymentPercent),
    0,
  );
  return `${Math.floor(total / 100)}.${String(total % 100).padStart(2, "0")}`;
}

/** A stage of the editor, before it is numbered. */
export interface DraftStage {
  type: string;
  name: string;
  paymentPercent: string;
  eventTypes: string[];
  latePenalty: boolean;
  offsetDays: number;
  approval?: "CONTRACT" | "NONE";
}

/**
 * The stages after the administrator ticked `types`: in the rule set's contract order, a stage
 * already there kept as it was (share and documents typed), a newly ticked one started from the
 * rule set's suggestion; stages of a type the list does not offer stay at the end.
 */
export function pickStages(
  current: DraftStage[],
  types: string[],
  defaults: {
    type: string;
    name: string;
    eventTypes: string[];
    latePenalty: boolean;
    offsetDays: number;
  }[],
  nameOf: (type: string, fallback: string) => string = (_type, name) => name,
): DraftStage[] {
  const offered = new Set(defaults.map((item) => item.type));
  const picked = defaults
    .filter((item) => types.includes(item.type))
    .flatMap((item) => {
      const kept = current.filter((stage) => stage.type === item.type);
      return kept.length
        ? kept
        : [
            {
              type: item.type,
              name: nameOf(item.type, item.name),
              paymentPercent: "",
              eventTypes: [...item.eventTypes],
              latePenalty: item.latePenalty,
              offsetDays: item.offsetDays,
            },
          ];
    });
  return [...picked, ...current.filter((stage) => !offered.has(stage.type))];
}

/** A catalogue name says something: three characters at least, as the service asks. */
export const NAME_MIN = 3;

/**
 * Whether a description says what a contract type or milestone type is: twenty characters and
 * three words at least, as the service asks (drafters pick by it, the contract reader matches by it).
 */
export const describes = (text?: string) => {
  const value = text?.trim() ?? "";
  return value.length >= 20 && value.split(/\s+/).length >= 3;
};

/** The form rules of a catalogue row's name and description, with their messages. */
export const catalogRules = (t: (key: string) => string) => ({
  name: [
    { required: true, message: t("errors.REQUIRED") },
    { whitespace: true, min: NAME_MIN, message: t("catalog.nameShort") },
  ],
  description: [
    { required: true, message: t("errors.REQUIRED") },
    {
      validator: (_: unknown, value?: string) =>
        !value?.trim() || describes(value)
          ? Promise.resolve()
          : Promise.reject(new Error(t("catalog.descriptionShort"))),
    },
  ],
});

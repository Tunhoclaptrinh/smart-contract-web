import "../registerLocales";
import { Grid, Steps } from "antd";
import { useTranslation } from "react-i18next";

/**
 * The whole way of a contract into force, one bar on every screen of it: the three drafting steps
 * (here), then signature positions, signing and in force (signing's pages show the same six with
 * `signing/components/WizardStepper`). The terms are checked against the file while drafting, so
 * there is no separate review step.
 */
export const JOURNEY_STEPS = [
  "terms",
  "milestones",
  "members",
  "signPositions",
  "sign",
  "effective",
] as const;
export type JourneyStep = (typeof JOURNEY_STEPS)[number];

/** The drafting steps a saved draft may jump between. */
const DRAFTING = 3;

export function ContractJourney({
  current,
  onChange,
}: {
  current: number;
  /** Jumps between the drafting steps; left out, the bar only shows where the contract is. */
  onChange?: (step: number) => void;
}) {
  const { t } = useTranslation("contracts");
  // A phone names only the current step, so six fit in one row.
  const compact = Grid.useBreakpoint().xs === true;
  return (
    <Steps
      size="small"
      responsive={false}
      current={current}
      onChange={onChange}
      aria-label={t("journey.label")}
      items={JOURNEY_STEPS.map((step, at) => ({
        title:
          compact && at !== current ? undefined : t(`journey.steps.${step}`),
        // Signing comes after sending; it is not a step the drafter jumps to.
        disabled: !onChange || at >= DRAFTING,
      }))}
      data-testid="journey-steps"
    />
  );
}

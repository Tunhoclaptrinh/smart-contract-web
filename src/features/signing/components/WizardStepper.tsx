import { Grid, Steps } from "antd";
import { useTranslation } from "react-i18next";

/**
 * The same six steps as the drafting bar (`contracts/components/ContractJourney`): the three of
 * drafting are behind once the contract reaches signing. The terms are checked against the file
 * while drafting, so there is no upload or review step here any more.
 */
export const WIZARD_STEPS = [
  "TERMS",
  "MILESTONES",
  "MEMBERS",
  "SIGN_POSITIONS",
  "SIGN",
  "EFFECTIVE",
] as const;
export type WizardStep = (typeof WIZARD_STEPS)[number];

/**
 * The steps of putting a contract into force, the same bar on every screen of that flow
 * (signature positions, signing, in force): one row across the top of the page, only the current
 * step named on a phone.
 */
export function WizardStepper({ current }: { current: WizardStep }) {
  const { t } = useTranslation("signing");
  const compact = Grid.useBreakpoint().xs === true;
  const index = WIZARD_STEPS.indexOf(current);
  return (
    <Steps
      size="small"
      responsive={false}
      current={index}
      aria-label={t("wizard.label")}
      items={WIZARD_STEPS.map((step, at) => ({
        title: compact && at !== index ? undefined : t(`wizard.steps.${step}`),
      }))}
      data-testid="wizard-steps"
      data-current-step={current}
    />
  );
}

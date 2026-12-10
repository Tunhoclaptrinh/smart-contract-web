import { MinusCircleOutlined } from "@ant-design/icons";
import { Popover } from "antd";
import { useTranslation } from "react-i18next";
import type { JourneyStage } from "./MilestoneJourney";
import { PendingDetailCard } from "./PendingItems";
import styles from "./MilestoneJourney.module.css";

const STAGES: JourneyStage[] = [
  "evidence",
  "approval",
  "dispute",
  "decision",
  "payment",
];

/**
 * The milestone's journey when execution cannot give the milestone: every stage keeps its place and
 * says there is no data. Nothing is drawn as done, blocking or waiting, since nobody said so.
 */
export function JourneyUnavailable({ current }: { current?: JourneyStage }) {
  const { t } = useTranslation("execution");
  return (
    <nav
      className={styles.journey}
      aria-label={t("journey.label")}
      data-testid="milestone-journey-unavailable"
    >
      <ol>
        {STAGES.map((stage) => (
          <li key={stage}>
            <Popover
              trigger={["hover", "focus"]}
              placement="bottom"
              destroyOnHidden
              content={
                <PendingDetailCard
                  title={t(`journey.${stage}`)}
                  hint={t("journeyState.none")}
                  rows={[]}
                />
              }
            >
              <span
                className={styles.stage}
                data-state="none"
                aria-current={current === stage ? "page" : undefined}
                tabIndex={0}
              >
                <MinusCircleOutlined className={styles.none} />
                <span className={styles.text}>
                  <span className={styles.name}>{t(`journey.${stage}`)}</span>
                  <span className={styles.status}>
                    {t("journeyState.none")}
                  </span>
                </span>
              </span>
            </Popover>
          </li>
        ))}
      </ol>
    </nav>
  );
}

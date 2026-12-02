import type { ReactNode } from "react";
import { UnavailablePanel } from "./UnavailablePanel";
import { Table, Typography } from "antd";
import { useTranslation } from "react-i18next";
import type { MilestoneDetail } from "../types";
import { Money } from "@/shared/ui/Money";
import styles from "./MilestoneDecision.module.css";

type Variable = MilestoneDetail["variables"][number];

/** The rule variables the engine evaluated the milestone with: business label first, rule name in grey. */
function VariablesPanelAvailable({ variables }: { variables: Variable[] }) {
  const { t, i18n } = useTranslation("milestones");
  if (!variables.length) return null;
  const label = (row: Variable) =>
    i18n.language.startsWith("vi") ? row.label.vi : row.label.en;
  const value = (row: Variable) =>
    row.name.endsWith("_vnd_mn") &&
    typeof row.value === "string" &&
    /^\d+$/.test(row.value) ? (
      <Money value={row.value} context="full" />
    ) : row.value === true ? (
      t("decisionLite.trace.variableYes")
    ) : row.value === false ? (
      t("decisionLite.trace.variableNo")
    ) : (
      (row.value ?? t("decisionLite.trace.variableEmpty"))
    );
  return (
    <section>
      <h3 className={styles.traceHeading}>
        {t("decisionLite.trace.variables")}
      </h3>
      <Table
        size="small"
        rowKey="name"
        pagination={false}
        dataSource={variables}
        showHeader={false}
        scroll={{ x: "max-content" }}
        columns={[
          {
            key: "label",
            render: (_, row) => (
              <span>
                {label(row)}{" "}
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {row.name}
                </Typography.Text>
              </span>
            ),
          },
          { key: "value", render: (_, row) => <b>{value(row)}</b> },
        ]}
      />
    </section>
  );
}

export function VariablesPanel({
  variables,
  values,
  state,
}: {
  state?: ReactNode;
  variables?: Variable[];
  values?: Record<string, string | boolean | null>;
}) {
  const { t } = useTranslation("milestones");
  const rows = values
    ? Object.entries(values).map(([name, value]) => ({
        name,
        value,
        label: {
          vi: t(`liveDecision.variables.${name}`, {
            lng: "vi",
            defaultValue: name,
          }),
          en: t(`liveDecision.variables.${name}`, {
            lng: "en",
            defaultValue: name,
          }),
        },
      }))
    : variables;
  if (!rows && state !== undefined)
    return (
      <section>
        <h3 className={styles.traceHeading}>
          {t("decisionLite.trace.variables")}
        </h3>
        {state}
      </section>
    );
  return rows ? (
    <VariablesPanelAvailable variables={rows} />
  ) : (
    <UnavailablePanel
      titleKey="decisionLite.trace.variables"
      featureKey="decision"
    />
  );
}

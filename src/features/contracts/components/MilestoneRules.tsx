import "../registerLocales";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { Button, Skeleton, Tag, Tooltip } from "antd";
import { InfoCircleOutlined } from "@ant-design/icons";
import { usePermission } from "@/shared/auth/Can";
import { Money } from "@/shared/ui/Money";
import { listRuleSets, type StoredRule } from "../api";
import type { Contract, Milestone } from "../types";
import styles from "./MilestoneRules.module.css";

const DECISION_COLOR: Record<StoredRule["decision"], string> = {
  RELEASE: "green",
  PENALTY: "orange",
  HOLD: "gold",
  REJECT: "red",
};

/**
 * Every rule set decision (TV5) holds; one read serves every milestone card. Only asked by a role
 * that may read them: any 403 replaces the whole page with the forbidden block.
 */
const useRuleSets = (enabled: boolean) =>
  useQuery({
    queryKey: ["rule-sets"],
    queryFn: listRuleSets,
    enabled,
    staleTime: 10 * 60 * 1000,
    retry: false,
  });

/** The active rules of one milestone type in the order the engine tries them. */
export function rulesFor(
  scopes: Record<string, { rules: StoredRule[] }>,
  ruleSetId: string,
  type: string,
): StoredRule[] {
  return (scopes[`${ruleSetId}:${type}`]?.rules ?? [])
    .filter((rule) => rule.active !== "FALSE")
    .sort((a, b) => Number(a.priority) - Number(b.priority));
}

/**
 * How the contract's rule set (decision, TV5) decides a milestone's payment, as both parties read
 * it before they sign: the conditions top to bottom, the first that holds deciding. Amounts are
 * told from the contract's terms; the engine's formula sits in a tooltip. Shown only to a role that may
 * read rule sets (`engine:read`).
 */
export function MilestoneRules({
  contract,
  milestone,
}: {
  contract: Contract;
  milestone: Milestone;
}) {
  const { t } = useTranslation("contracts");
  const { t: td } = useTranslation("domain");
  const canRead = usePermission("engine:read");
  const ruleSets = useRuleSets(canRead && !!contract.ruleSetId);
  const [shown, setShown] = useState(false);
  // The rules are how the buyer decides its own payments: a role that may not read them (a
  // supplier) has no part to see.
  if (!canRead || !contract.ruleSetId) return null;

  const set = ruleSets.data
    ? (ruleSets.data.find(
        (s) =>
          s.id === contract.ruleSetId && s.version === contract.ruleSetVersion,
      ) ?? ruleSets.data.find((s) => s.id === contract.ruleSetId))
    : undefined;
  const rules = set ? rulesFor(set.scopes, set.id, milestone.type) : [];

  const amountOf = (rule: StoredRule) => {
    if (rule.decision === "RELEASE")
      return (
        <>
          {t("detail.rules.amount.release")}{" "}
          <Money value={milestone.plannedVnd} context="full" />
        </>
      );
    if (rule.decision === "PENALTY")
      return milestone.latePenalty
        ? t("detail.rules.amount.penalty", {
            rate: contract.penaltyRatePct,
            grace: contract.graceDays,
            cap: contract.maxPenaltyPct,
          })
        : t("detail.rules.amount.noPenalty");
    return null;
  };

  let body;
  if (ruleSets.isPending) body = <Skeleton active title={false} />;
  else if (!set || !rules.length) {
    body = (
      <div className={styles.notice} data-testid="milestone-rules-hidden">
        {t(set ? "detail.rules.empty" : "detail.rules.unavailable")}
      </div>
    );
  } else
    body = (
      <ol className={styles.list}>
        {rules.map((rule, index) => {
          const amount = amountOf(rule);
          const formula =
            rule.decision === "PENALTY"
              ? milestone.latePenalty
                ? rule.penalty_amount_formula
                : ""
              : rule.payable_amount_formula;
          return (
            <li
              key={rule.rule_id}
              className={styles.rule}
              data-testid="milestone-rule"
            >
              <span className={styles.order}>{index + 1}</span>
              <div>
                <div className={styles.when}>
                  {td(`reason.${rule.reason_code}`, {
                    defaultValue: rule.reason_code,
                  })}
                </div>
                {amount ? (
                  <div className={styles.amount}>
                    {amount}{" "}
                    {formula && formula !== "0" ? (
                      <Tooltip
                        title={
                          <>
                            {t("detail.rules.formula")}: <code>{formula}</code>
                          </>
                        }
                      >
                        <InfoCircleOutlined
                          aria-label={t("detail.rules.formula")}
                        />
                      </Tooltip>
                    ) : null}
                  </div>
                ) : null}
              </div>
              <Tag
                className={styles.result}
                color={DECISION_COLOR[rule.decision]}
                bordered={false}
              >
                {td(`decision.${rule.decision}`)}
              </Tag>
            </li>
          );
        })}
      </ol>
    );

  return (
    <section className={styles.rules} data-testid="milestone-rules">
      <div className={styles.title}>
        <b>{t("detail.rules.title")}</b>
        <Button
          type="link"
          size="small"
          className={styles.toggle}
          aria-expanded={shown}
          onClick={() => setShown((value) => !value)}
          data-testid="milestone-rules-toggle"
        >
          {shown
            ? t("detail.rules.hide")
            : rules.length
              ? t("detail.rules.show", { count: rules.length })
              : t("detail.rules.showAny")}
        </Button>
      </div>
      {shown ? (
        <>
          <div className={styles.hint}>{t("detail.rules.hint")}</div>
          {body}
        </>
      ) : null}
    </section>
  );
}

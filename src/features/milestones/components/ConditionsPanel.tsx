import type { ReactNode } from "react";
import { UnavailablePanel } from "./UnavailablePanel";
import { ExecutionConditions } from "./ExecutionConditions";
import type { PendingItem } from "../api";
import { Collapse } from "antd";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import type { Evaluation } from "../types";
import { CheckList, InfoGrid, SideSection } from "@/shared/ui/SidePanel";
import styles from "./MilestoneDecision.module.css";

/** `EVENT:INVOICE` → "Hoá đơn", `APPROVAL_QUORUM:2` → "Đủ 2 vai trò phê duyệt". */
function tokenText(t: TFunction, token: string) {
  const [kind, arg] = token.split(":");
  if (kind === "EVENT") return t("domain:eventType." + arg);
  if (kind === "APPROVAL_QUORUM")
    return t("milestones:decision.tokens.quorum", { count: Number(arg) });
  return t(`milestones:decision.tokens.${kind}`, { defaultValue: token });
}

/** Conditions met/missing and the facts the rule evaluated. */
function ConditionsPanelAvailable({ evaluation }: { evaluation: Evaluation }) {
  const { t } = useTranslation("milestones");
  const { t: td } = useTranslation("domain");
  const facts = evaluation.facts;
  const missing = t("liveDecision.missingValue");
  const linked = (token: string) => tokenText(t, token);
  return (
    <SideSection title={t("decision.conditions.title")}>
      <CheckList
        labels={{
          ok: t("decisionLite.conditionMet"),
          missing: t("decisionLite.conditionMissing"),
        }}
        items={[
          ...(facts.conditionsMet ?? []).map((token) => ({
            key: token,
            ok: true,
            text: linked(token),
          })),
          ...(facts.missingConditions ?? []).map((token) => ({
            key: token,
            ok: false,
            text: linked(token),
          })),
        ]}
      />
      <Collapse
        ghost
        size="small"
        className={styles.more}
        items={[
          {
            key: "facts",
            label: t("decisionLite.more"),
            children: (
              <InfoGrid
                items={[
                  {
                    key: "events",
                    label: t("decision.facts.requiredEvents"),
                    value:
                      facts.validRequiredEventCount !== undefined &&
                      facts.requiredEventCount !== undefined
                        ? `${facts.validRequiredEventCount}/${facts.requiredEventCount}`
                        : missing,
                  },
                  {
                    key: "missing",
                    label: t("decision.facts.missing"),
                    value:
                      facts.missing
                        ?.map((type) => td(`eventType.${type}`))
                        .join(", ") || "—",
                  },
                  {
                    key: "unauthorized",
                    label: t("decisionLite.facts.unauthorized"),
                    value: facts.unauthorized?.join(", ") ?? missing,
                  },
                  {
                    key: "duplicates",
                    label: t("decision.facts.duplicates"),
                    value:
                      facts.duplicates === undefined
                        ? missing
                        : facts.duplicates
                            .map(([dup, of]) => `${dup} → ${of}`)
                            .join(", ") || "0",
                  },
                  {
                    key: "dispute",
                    label: t("decision.facts.openDispute"),
                    value:
                      facts.openDisputeIds === undefined
                        ? missing
                        : facts.openDisputeIds.join(", ") ||
                          t("decision.facts.none"),
                  },
                  {
                    key: "rejections",
                    label: t("decision.facts.rejections"),
                    value: facts.validRejectionCount ?? missing,
                  },
                  {
                    key: "approvals",
                    label: t("decision.facts.approvals"),
                    value:
                      facts.approvalRequired === undefined
                        ? missing
                        : facts.approvalRequired
                          ? t("decision.facts.approvalValue", {
                              done: facts.validApprovalCount ?? missing,
                              quorum: facts.quorum ?? missing,
                              roles: missing,
                            })
                          : t("decision.facts.noApproval"),
                  },
                  {
                    key: "voided",
                    label: t("decisionLite.facts.voided"),
                    value: facts.voided?.join(", ") ?? missing,
                  },
                ]}
              />
            ),
          },
        ]}
      />
    </SideSection>
  );
}

export function ConditionsPanel({
  evaluation,
  items,
  placeholder,
}: {
  evaluation?: Evaluation;
  items?: PendingItem[];
  placeholder?: ReactNode;
}) {
  const { t } = useTranslation("milestones");
  if (placeholder !== undefined && !evaluation)
    return (
      <SideSection title={t("decisionLite.conditionsTitle")}>
        {placeholder}
      </SideSection>
    );
  return evaluation ? (
    <ConditionsPanelAvailable evaluation={evaluation} />
  ) : (
    <>
      {items ? <ExecutionConditions items={items} /> : null}
      <UnavailablePanel titleKey="decisionLite.conditionsTitle" />
    </>
  );
}

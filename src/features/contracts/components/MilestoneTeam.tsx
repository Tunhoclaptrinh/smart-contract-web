import "../registerLocales";
import { useTranslation } from "react-i18next";
import { Select, Tag, Typography } from "antd";
import { CheckCircleOutlined, WarningOutlined } from "@ant-design/icons";
import { formatDecimalString } from "@/shared/lib/format";
import { formatDay } from "../lib/dates";
import {
  canExecute,
  coverageOf,
  setApprover,
  setExecutor,
  type MemberRow,
  type SideOf,
} from "../lib/members";
import type { ApprovalPolicy, Milestone } from "../types";
import styles from "./MilestoneTeam.module.css";

/**
 * Step 3 by milestone: for each one, who carries it out and who approves it, the documents it asks
 * for and who submits them, and what it still lacks. Picking someone here edits the same members
 * as the table ("Theo người"); the choices offered keep BR-A06 (the documents' party carries out)
 * and BR-A07 (never carried out and approved by the same member).
 */
export function MilestoneTeam({
  milestones,
  rows,
  onChange,
  approvalPolicy,
  sideOf,
  docName,
  who,
}: {
  milestones: Milestone[];
  rows: MemberRow[];
  onChange: (rows: MemberRow[]) => void;
  approvalPolicy?: ApprovalPolicy;
  sideOf: SideOf;
  docName: (code: string) => string;
  who: (userId: string) => string;
}) {
  const { t } = useTranslation("contracts");
  const { t: td } = useTranslation("domain");
  const { t: tc } = useTranslation("common");
  const roleName = (role?: string) =>
    role ? tc(`roles.${role}.name`, { defaultValue: role }) : "";
  const label = (index: number) =>
    [who(rows[index].userId.trim()), roleName(rows[index].role)]
      .filter(Boolean)
      .join(" · ");
  const coverage = milestones.map((m) => coverageOf(m, rows, approvalPolicy));
  const done = coverage.filter((c) => c.complete).length;

  return (
    <div className={styles.list} data-testid="milestone-team">
      <div className={styles.summary}>
        <Typography.Text strong>
          {t("draft.members.byMilestone")}
        </Typography.Text>
        <span>
          {t("draft.members.staffed", { done, count: milestones.length })}
        </span>
      </div>
      {!rows.some((row) => row.party === "SUPPLIER" && row.userId.trim()) ? (
        <Typography.Text type="warning" data-testid="no-supplier-member">
          {t("draft.members.pickersEmpty")}
        </Typography.Text>
      ) : null}
      {milestones.map((m, at) => {
        const cover = coverage[at];
        const named = (index: number) => !!rows[index].userId.trim();
        const canCarry = rows.flatMap((row, index) =>
          named(index) &&
          !cover.executors.includes(index) &&
          !row.approves.includes(m.sequence) &&
          canExecute(row.party, m, sideOf)
            ? [{ value: index, label: label(index) }]
            : [],
        );
        const canApprove = rows.flatMap((row, index) =>
          named(index) &&
          row.party === "BUYER" &&
          !cover.approvers.includes(index) &&
          !row.executes.includes(m.sequence)
            ? [{ value: index, label: label(index) }]
            : [],
        );
        const name = td(`milestoneType.${m.type}`, { defaultValue: m.name });
        return (
          <section
            key={m.sequence}
            className={[styles.card, cover.complete ? "" : styles.gap].join(
              " ",
            )}
            aria-label={t("draft.members.milestoneLabel", {
              no: m.sequence,
              name,
            })}
            data-testid="milestone-team-card"
          >
            <div className={styles.head}>
              <span className={styles.number}>{m.sequence}</span>
              <span className={styles.name}>{name}</span>
              <span className={styles.meta}>
                {[
                  m.paymentPercent
                    ? `${formatDecimalString(m.paymentPercent)}%`
                    : "",
                  m.dueDate
                    ? t("draft.suggest.due", { date: formatDay(m.dueDate) })
                    : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
              <span className={styles.status}>
                {cover.complete ? (
                  <>
                    <CheckCircleOutlined /> {t("draft.members.complete")}
                  </>
                ) : (
                  <>
                    <WarningOutlined />{" "}
                    {t(
                      cover.needsExecutor && cover.needsApprover
                        ? "draft.members.incomplete"
                        : cover.needsExecutor
                          ? "draft.members.needsExecutor"
                          : cover.needsApprover
                            ? "draft.members.needsApprover"
                            : "draft.members.selfApproved",
                    )}
                  </>
                )}
              </span>
            </div>
            <div className={styles.flow}>
              <div className={styles.lane}>
                <span className={styles.laneLabel}>
                  {t("draft.members.executes")}
                </span>
                <div className={styles.chips}>
                  {cover.executors.map((index) => (
                    <Tag
                      key={index}
                      title={label(index)}
                      closable
                      color={rows[index].party === "SUPPLIER" ? "gold" : "blue"}
                      onClose={() =>
                        onChange(
                          setExecutor(
                            rows,
                            index,
                            m,
                            false,
                            milestones,
                            sideOf,
                          ),
                        )
                      }
                    >
                      {who(rows[index].userId.trim())}
                    </Tag>
                  ))}
                  {!cover.executors.length ? (
                    <span className={styles.missing}>
                      {t("draft.members.noExecutor")}
                    </span>
                  ) : null}
                  <Select<number>
                    size="small"
                    variant="filled"
                    value={null}
                    placeholder={t("draft.members.addPerson")}
                    options={canCarry}
                    disabled={!canCarry.length}
                    popupMatchSelectWidth={260}
                    style={{ minWidth: 140 }}
                    aria-label={t("draft.members.addExecutor", {
                      no: m.sequence,
                    })}
                    onChange={(index) =>
                      onChange(
                        setExecutor(rows, index, m, true, milestones, sideOf),
                      )
                    }
                  />
                </div>
              </div>
              <div className={styles.lane}>
                <span className={styles.laneLabel}>
                  {t("draft.members.approves")}
                </span>
                {cover.needsApproval ? (
                  <div className={styles.chips}>
                    {cover.approvers.map((index) => (
                      <Tag
                        key={index}
                        title={label(index)}
                        closable
                        color="purple"
                        onClose={() =>
                          onChange(setApprover(rows, index, m.sequence, false))
                        }
                      >
                        {who(rows[index].userId.trim())}
                      </Tag>
                    ))}
                    <Select<number>
                      size="small"
                      variant="filled"
                      value={null}
                      placeholder={t("draft.members.addPerson")}
                      options={canApprove}
                      disabled={!canApprove.length}
                      popupMatchSelectWidth={260}
                      style={{ minWidth: 140 }}
                      aria-label={t("draft.members.addApprover", {
                        no: m.sequence,
                      })}
                      onChange={(index) =>
                        onChange(setApprover(rows, index, m.sequence, true))
                      }
                    />
                    {!cover.approvers.length ? (
                      <Typography.Text
                        type={
                          cover.approvingRoles.every((r) => r.holders.length)
                            ? "secondary"
                            : "warning"
                        }
                        data-testid="approve-by-role"
                      >
                        {t("draft.members.byRole", {
                          roles: cover.approvingRoles
                            .map(({ role, holders }) =>
                              holders.length
                                ? `${roleName(role)} (${holders
                                    .map((i) => who(rows[i].userId.trim()))
                                    .join(", ")})`
                                : t("draft.members.roleNobody", {
                                    role: roleName(role),
                                  }),
                            )
                            .join("; "),
                        })}
                      </Typography.Text>
                    ) : null}
                    {cover.selfApproved ? (
                      <Typography.Text
                        type="danger"
                        data-testid="self-approval"
                      >
                        {t("draft.members.selfApprovedHint")}
                      </Typography.Text>
                    ) : cover.executingApprovers.length &&
                      !cover.needsApprover ? (
                      <Typography.Text
                        type="secondary"
                        data-testid="second-approver-note"
                      >
                        {t("draft.members.secondApproverNote", {
                          names: cover.executingApprovers
                            .map((i) => who(rows[i].userId.trim()))
                            .join(", "),
                        })}
                      </Typography.Text>
                    ) : null}
                  </div>
                ) : (
                  <Typography.Text type="secondary">
                    {m.approval === "NONE"
                      ? t("draft.members.noApproval")
                      : t("draft.members.autoApproval")}
                  </Typography.Text>
                )}
              </div>
            </div>
            {m.eventTypes?.length ? (
              <div className={styles.docs}>
                <span>{t("draft.members.documents")}</span>
                {m.eventTypes.map((event) => {
                  const by = rows.filter(
                    (row) =>
                      row.userId.trim() &&
                      row.eventTypes.includes(event) &&
                      row.executes.includes(m.sequence),
                  );
                  return (
                    <Tag
                      key={event}
                      color={by.length ? undefined : "warning"}
                      title={
                        by.length
                          ? by.map((row) => who(row.userId.trim())).join(", ")
                          : t("draft.members.noSubmitter")
                      }
                    >
                      {docName(event)}
                    </Tag>
                  );
                })}
              </div>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}

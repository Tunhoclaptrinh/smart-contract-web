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
  MEMBER_ROLES,
} from "../lib/members";
import type { DirectoryPerson } from "../api";
import type { ApprovalPolicy, Milestone, Party } from "../types";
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
  directory,
}: {
  milestones: Milestone[];
  rows: MemberRow[];
  onChange: (rows: MemberRow[]) => void;
  approvalPolicy?: ApprovalPolicy;
  sideOf: SideOf;
  docName: (code: string) => string;
  who: (userId: string) => string;
  /**
   * The people of a party's company the drafter may bring onto the contract from here (null: the
   * directory cannot be read). Picking one adds them as a member, so no sample is needed first.
   */
  directory?: (party: Party) => DirectoryPerson[] | null;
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
  /** A directory person who is not a member yet becomes one, with their role when it fits. */
  const joined = (person: DirectoryPerson, party: Party): MemberRow[] => [
    ...rows,
    {
      userId: person.userId,
      party,
      role: MEMBER_ROLES[party].includes(person.role) ? person.role : undefined,
      executes: [],
      approves: [],
      eventTypes: [],
    },
  ];
  const newcomers = (party: Party) =>
    (directory?.(party) ?? []).filter(
      (person) => !rows.some((row) => row.userId.trim() === person.userId),
    );
  const personLabel = (person: DirectoryPerson) =>
    [person.name || person.userId, roleName(person.role)]
      .filter(Boolean)
      .join(" · ");
  /** The rows after picking an option, and the index of the person picked in them. */
  const pick = (key: string): [MemberRow[], number] => {
    if (key.startsWith("r")) return [rows, Number(key.slice(1))];
    const [party, userId] = [
      key.slice(1, key.indexOf(":")),
      key.slice(key.indexOf(":") + 1),
    ];
    const person = (directory?.(party as Party) ?? []).find(
      (item) => item.userId === userId,
    )!;
    const next = joined(person, party as Party);
    return [next, next.length - 1];
  };
  /** Members first, then the company's other people under their own heading. */
  const withNewcomers = (
    members: { value: string; label: string }[],
    others: { value: string; label: string }[],
  ) => [
    ...(members.length
      ? [{ label: t("draft.members.groupMembers"), options: members }]
      : []),
    ...(others.length
      ? [{ label: t("draft.members.groupDirectory"), options: others }]
      : []),
  ];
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
            ? [{ value: `r${index}`, label: label(index) }]
            : [],
        );
        const canCarryNew = (["BUYER", "SUPPLIER"] as Party[])
          .filter((party) => canExecute(party, m, sideOf))
          .flatMap((party) =>
            newcomers(party).map((person) => ({
              value: `p${party}:${person.userId}`,
              label: personLabel(person),
            })),
          );
        const canApprove = rows.flatMap((row, index) =>
          named(index) &&
          row.party === "BUYER" &&
          !cover.approvers.includes(index) &&
          !row.executes.includes(m.sequence)
            ? [{ value: `r${index}`, label: label(index) }]
            : [],
        );
        const canApproveNew = newcomers("BUYER").map((person) => ({
          value: `pBUYER:${person.userId}`,
          label: personLabel(person),
        }));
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
                  <Select<string>
                    size="small"
                    variant="filled"
                    value={null}
                    placeholder={t("draft.members.addPerson")}
                    options={withNewcomers(canCarry, canCarryNew)}
                    disabled={!canCarry.length && !canCarryNew.length}
                    popupMatchSelectWidth={260}
                    style={{ minWidth: 140 }}
                    aria-label={t("draft.members.addExecutor", {
                      no: m.sequence,
                    })}
                    onChange={(key) => {
                      const [next, at] = pick(key);
                      onChange(
                        setExecutor(next, at, m, true, milestones, sideOf),
                      );
                    }}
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
                    <Select<string>
                      size="small"
                      variant="filled"
                      value={null}
                      placeholder={t("draft.members.addPerson")}
                      options={withNewcomers(canApprove, canApproveNew)}
                      disabled={!canApprove.length && !canApproveNew.length}
                      popupMatchSelectWidth={260}
                      style={{ minWidth: 140 }}
                      aria-label={t("draft.members.addApprover", {
                        no: m.sequence,
                      })}
                      onChange={(key) => {
                        const [next, at] = pick(key);
                        onChange(setApprover(next, at, m.sequence, true));
                      }}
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

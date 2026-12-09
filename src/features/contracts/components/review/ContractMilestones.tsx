/**
 * The milestones tab of the contract page: each milestone as a foldable item on a timeline, with
 * its share, due date, documents, who carries it out and who approves it.
 */
import "../../registerLocales";
import { memo, useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { milestoneLabel } from "../../lib/milestones";
import { Button, Segmented, Tag } from "antd";
import { RightOutlined } from "@ant-design/icons";
import { Money } from "@/shared/ui/Money";
import { useEvidenceTypes } from "../../hooks/useCatalog";
import { Panel } from "@/shared/ui/Panel";
import { MilestoneRules } from "../MilestoneRules";
import { formatDay } from "../../lib/dates";
import { toMemberRows } from "../../lib/members";
import type { Contract, Milestone } from "../../types";
import styles from "../../pages/ContractReviewPage.module.css";

import { RUNNING, type Names } from "./types";

type MilestoneFilter = "all" | "open" | "done";
/** The first milestone starts open, the rest folded to one line each, as on CodeCash. */
const OPEN_AT_START = 1;

/**
 * The milestones as CodeCash's timeline: a filter (all, to handle, eligible), open or fold all,
 * and a card per milestone on a rail. Before the contract runs none is eligible yet; each card
 * says who carries it out and who approves it (the members' duties), its documents and terms.
 */
export function MilestoneTimeline({
  contract,
  names,
}: {
  contract: Contract;
  names: Names;
}) {
  const { t } = useTranslation("contracts");
  const milestones = contract.milestones;
  const [filter, setFilter] = useState<MilestoneFilter>("all");
  const [open, setOpen] = useState<Set<number>>(
    () => new Set(milestones.slice(0, OPEN_AT_START).map((m) => m.sequence)),
  );
  // Eligibility is execution's; nothing is eligible before the contract runs.
  const finished = 0;
  const shown = filter === "done" ? [] : milestones;
  const allOpen = shown.every((m) => open.has(m.sequence));
  // Who carries out and who approves each milestone, worked out once per contract, so an item's
  // lists keep their identity between renders and memo can skip the items that did not change.
  const people = useMemo(() => {
    const rows = toMemberRows(contract.members);
    const of = (sequence: number, duty: "executes" | "approves") =>
      rows
        .filter((row) => row[duty].includes(sequence))
        .map((row) => names.who(row.userId));
    return new Map(
      milestones.map((m) => [
        m.sequence,
        {
          executors: of(m.sequence, "executes"),
          approvers: of(m.sequence, "approves"),
        },
      ]),
    );
  }, [contract.members, milestones, names]);
  // One callback for every item (the item passes its own number): stable, so memo holds.
  const toggle = useCallback(
    (sequence: number) =>
      setOpen((current) => {
        const next = new Set(current);
        if (next.has(sequence)) next.delete(sequence);
        else next.add(sequence);
        return next;
      }),
    [],
  );
  return (
    <div className={styles.timelineWrap}>
      <div className={styles.timelineBar}>
        <Segmented<MilestoneFilter>
          size="small"
          value={filter}
          onChange={setFilter}
          options={[
            {
              value: "all",
              label: t("detail.timeline.all", { count: milestones.length }),
            },
            {
              value: "open",
              label: t("detail.timeline.open", {
                count: milestones.length - finished,
              }),
            },
            {
              value: "done",
              label: t("detail.timeline.done", { count: finished }),
            },
          ]}
          data-testid="milestone-filter"
        />
        <Button
          type="link"
          size="small"
          onClick={() =>
            setOpen(
              allOpen ? new Set() : new Set(milestones.map((m) => m.sequence)),
            )
          }
          data-testid="milestone-toggle-all"
        >
          {allOpen
            ? t("detail.timeline.collapseAll")
            : t("detail.timeline.expandAll")}
        </Button>
      </div>
      {shown.length ? (
        <ol className={styles.timeline} data-testid="milestone-timeline">
          {shown.map((m, index) => (
            <MilestoneItem
              key={m.sequence}
              milestone={m}
              contract={contract}
              running={RUNNING.has(contract.state)}
              executors={people.get(m.sequence)?.executors ?? NOBODY}
              approvers={people.get(m.sequence)?.approvers ?? NOBODY}
              isLast={index === shown.length - 1}
              open={open.has(m.sequence)}
              onToggle={toggle}
            />
          ))}
        </ol>
      ) : (
        <p className={styles.empty}>{t(`detail.timeline.none.${filter}`)}</p>
      )}
    </div>
  );
}

const NOBODY: string[] = [];

/**
 * One milestone of the timeline. Memoised: opening one milestone redraws that one only, not the
 * whole list (measured with React's Profiler in ContractMilestones.test.tsx: 40 items → 1).
 */
const MilestoneItem = memo(function MilestoneItem({
  milestone: m,
  contract,
  running,
  executors,
  approvers,
  isLast,
  open,
  onToggle,
}: {
  milestone: Milestone;
  contract: Contract;
  running: boolean;
  executors: string[];
  approvers: string[];
  isLast: boolean;
  open: boolean;
  onToggle: (sequence: number) => void;
}) {
  const { t } = useTranslation("contracts");
  const { t: td } = useTranslation("domain");
  // Registers the catalogue's document names (`domain:eventType.<code>`).
  useEvidenceTypes();
  const due = m.dueDate
    ? t("detail.milestone.due", { date: formatDay(m.dueDate) })
    : t("detail.milestone.noDue");
  // The share of the value sits with the terms, so the head keeps CodeCash's name, state, amount.
  const terms = [
    t("detail.milestone.share", { percent: m.paymentPercent }),
    t(`detail.milestone.approval.${m.approval ?? "CONTRACT"}`),
    m.latePenalty
      ? t("detail.milestone.penaltyOn")
      : t("detail.milestone.penaltyOff"),
  ].join(" · ");
  return (
    <li className={styles.milestone} data-testid="milestone-item">
      <div className={styles.rail}>
        {isLast ? null : <span className={styles.railLine} />}
        <span className={`${styles.marker} ${styles.markerActive}`}>
          {m.sequence}
        </span>
      </div>
      <Panel
        as="div"
        className={`${styles.milestoneCard} ${styles.cardActive}`}
      >
        <div
          className={styles.cardHead}
          role="button"
          tabIndex={0}
          aria-expanded={open}
          onClick={() => onToggle(m.sequence)}
          onKeyDown={(event) => {
            if (event.target !== event.currentTarget) return;
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              onToggle(m.sequence);
            }
          }}
          data-testid="milestone-head"
        >
          <div className={styles.nameRow}>
            <RightOutlined
              className={styles.chevron}
              data-open={open || undefined}
              aria-hidden
            />
            <b className={styles.name}>
              {td("milestoneNo", { no: m.sequence })} · {milestoneLabel(m, td)}
            </b>
            <Tag
              color={running ? "processing" : "default"}
              style={{ margin: 0 }}
            >
              {running
                ? t("detail.milestone.running")
                : t("detail.milestone.notStarted")}
            </Tag>
            {m.source === "EDITED" ? (
              <Tag color="processing" bordered={false} style={{ margin: 0 }}>
                {t("draft.milestones.edited")}
              </Tag>
            ) : null}
            {m.source === "ADDED" ? (
              <Tag color="warning" bordered={false} style={{ margin: 0 }}>
                {t("draft.milestones.added")}
              </Tag>
            ) : null}
          </div>
          <div className={styles.amountBlock}>
            <Money
              value={m.plannedVnd}
              context="full"
              className={styles.amount}
            />
          </div>
          {open ? null : (
            <div className={styles.foldedLine}>
              <span className={styles.due}>
                {due} · {terms}
              </span>
            </div>
          )}
        </div>
        {open ? (
          <div className={styles.cardBody}>
            <div className={styles.info}>
              <div className={styles.meta}>
                <span className={styles.due}>{due}</span>
                {(m.eventTypes ?? []).map((event) => (
                  <Tag key={event} color="blue" bordered={false}>
                    {td(`eventType.${event}`, { defaultValue: event })}
                  </Tag>
                ))}
              </div>
              {m.evidenceNote ? (
                <div
                  className={styles.fact}
                  data-testid="milestone-evidence-note"
                >
                  <span className={styles.factLabel}>
                    {t("draft.milestones.evidenceNote")}{" "}
                  </span>
                  <b>{m.evidenceNote}</b>
                </div>
              ) : null}
              <div className={styles.fact}>
                <span className={styles.factLabel}>
                  {t("detail.milestone.terms")}{" "}
                </span>
                <b>{terms}</b>
              </div>
              <div className={styles.fact}>
                <span className={styles.factLabel}>
                  {t("detail.milestone.executors")}{" "}
                </span>
                <b>{executors.join(", ") || t("detail.milestone.nobody")}</b>
              </div>
              <div className={styles.fact}>
                <span className={styles.factLabel}>
                  {t("detail.milestone.approvers")}{" "}
                </span>
                <b>{approvers.join(", ") || t("detail.milestone.nobody")}</b>
              </div>
            </div>
            <MilestoneRules contract={contract} milestone={m} />
          </div>
        ) : null}
      </Panel>
    </li>
  );
});

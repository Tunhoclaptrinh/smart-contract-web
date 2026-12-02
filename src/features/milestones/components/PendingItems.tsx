import "../locales";
import type { ReactNode } from "react";
import {
  CheckCircleFilled,
  ClockCircleOutlined,
  ExclamationCircleFilled,
} from "@ant-design/icons";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import type { MilestoneDetail, PendingItem, Side } from "@scw/contracts";
import type { PendingItem as ExecutionPendingItem } from "../api";
import { formatDate, formatDateTime } from "@/shared/lib/format";
import { PersonChip } from "./PersonChip";
import styles from "./MilestoneDecision.module.css";

/**
 * The hover card of one pending item ("who must do what next"), as the old milestone screen drew
 * it. Every field comes from the item; a field the API does not give stays empty.
 */

type Rules = MilestoneDetail["rules"];
interface Progress {
  done: number;
  quorum: number;
}

/** The thing to do, in business words: the document, the approving role, or the kind of item. */
export function pendingTitle(td: TFunction, item: PendingItem) {
  if (item.kind === "EVIDENCE" || item.kind === "UNAUTHORIZED")
    return td(`eventType.${item.subject}`);
  if (item.kind === "APPROVAL") return td(`approvalRole.${item.subject}`);
  return td(`pendingKind.${item.kind}`);
}

const rolesText = (tc: TFunction, item: Pick<PendingItem, "roles">) =>
  item.roles.map((role) => tc(`roles.${role}.name`)).join(" / ");

function StateIcon({ item }: { item: PendingItem }) {
  const { t: td } = useTranslation("domain");
  const label = td(`pendingState.${item.state}`);
  if (item.state === "DONE")
    return (
      <CheckCircleFilled
        className={styles.pendingIconDone}
        role="img"
        aria-label={label}
      />
    );
  if (item.state === "BLOCKING")
    return (
      <ExclamationCircleFilled
        className={styles.pendingIconBlocking}
        role="img"
        aria-label={label}
      />
    );
  return (
    <ClockCircleOutlined
      className={styles.pendingIconWaiting}
      role="img"
      aria-label={label}
    />
  );
}

function People({ item, limit = 2 }: { item: PendingItem; limit?: number }) {
  const { t } = useTranslation("milestones");
  const { t: tc } = useTranslation("common");
  if (!item.people.length)
    return <span className={styles.pendingMuted}>{t("pending.noPeople")}</span>;
  const shown = item.people.slice(0, limit);
  const rest = item.people.length - shown.length;
  return (
    <span className={styles.pendingPeople}>
      {shown.map((person) => (
        <PersonChip
          key={person.userId}
          person={person}
          organizationName={item.organization.name}
          roleLabel={rolesText(tc, item)}
        />
      ))}
      {rest > 0 ? <span className={styles.pendingMuted}>+{rest}</span> : null}
    </span>
  );
}

/** Everything about one item: the hover card behind its title. */
export function PendingCard({
  item,
  rules,
  progress,
}: {
  item: PendingItem;
  rules?: Rules;
  progress?: Progress;
}) {
  const { t } = useTranslation("milestones");
  const { t: td } = useTranslation("domain");
  const { t: tc } = useTranslation("common");
  const rule = item.rule
    ? rules?.find((r) => r.id === item.rule?.id)
    : undefined;
  const rows: Array<{ key: string; label: string; value: ReactNode }> = [
    {
      key: "party",
      label: t("pending.field.party"),
      value:
        td(`side.${item.side}`) +
        (item.organization.name ? ` · ${item.organization.name}` : ""),
    },
    { key: "role", label: t("pending.field.role"), value: rolesText(tc, item) },
  ];
  if (item.done)
    rows.push({
      key: "done",
      label: t("pending.field.done"),
      value: item.done.by ? (
        <span className={styles.pendingPeople}>
          <PersonChip
            person={item.done.by}
            organizationName={item.organization.name}
          />
          {formatDateTime(item.done.at)}
        </span>
      ) : (
        t("pending.doneBy", {
          name: item.done.byName,
          at: formatDateTime(item.done.at),
        })
      ),
    });
  else
    rows.push({
      key: "people",
      label: t("pending.field.people"),
      value: <People item={item} limit={6} />,
    });
  if (progress && item.kind === "APPROVAL")
    rows.push({
      key: "progress",
      label: t("pending.field.progress"),
      value: t("pending.progress", { ...progress }),
    });
  if (item.state !== "DONE" && item.waitingDays !== null)
    rows.push({
      key: "waited",
      label: t("pending.field.waited"),
      value:
        item.waitingDays === 0
          ? t("pending.waitedToday")
          : t("pending.waited", { count: item.waitingDays }),
    });
  if (item.dueBy)
    rows.push({
      key: "deadline",
      label: t("pending.field.deadline"),
      value:
        formatDate(item.dueBy) +
        (item.overdueDays > 0 && item.state !== "DONE"
          ? ` · ${t("pending.overdue", { count: item.overdueDays })}`
          : ""),
    });
  if (item.graceUntil)
    rows.push({
      key: "grace",
      label: t("pending.field.grace"),
      value: formatDate(item.graceUntil),
    });
  if (item.rule)
    rows.push({
      key: "rule",
      label: t("pending.field.rule"),
      value: t("pending.ruleValue", {
        priority: item.rule.priority,
        reason: rule
          ? td(`reason.${rule.reasonCode}`)
          : td(`pendingKind.${item.kind}`),
      }),
    });
  const shown = rows.filter((row) => row.value !== "");
  return (
    <div className={styles.pendingCard} data-testid="pending-card">
      <div className={styles.pendingCardHead}>
        <StateIcon item={item} />
        <b>{pendingTitle(td, item)}</b>
      </div>
      <p className={styles.pendingCardHint}>
        {t(`pending.hint.${item.state}`)}
      </p>
      <dl className={styles.pendingCardRows}>
        {shown.map((row) => (
          <div key={row.key}>
            <dt>{row.label}</dt>
            <dd>{row.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/**
 * What execution returns for a pending item is `{ key, kind, state, side, subject }`. The rest of
 * the old shape (organization, people, dates, rule) is not in the API, so it stays empty here and
 * the card shows only what is known.
 */
export function fromExecution(item: ExecutionPendingItem): PendingItem {
  return {
    key: item.key,
    kind: item.kind as PendingItem["kind"],
    state: item.state as PendingItem["state"],
    rule: null,
    subject: item.subject as PendingItem["subject"],
    side: item.side as Side,
    organization: { id: "", name: "" },
    roles: [],
    people: [],
    done: null,
    waitingSince: null,
    waitingDays: null,
    dueBy: null,
    graceUntil: null,
    overdueDays: 0,
    action: null,
  };
}

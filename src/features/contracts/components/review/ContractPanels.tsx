/**
 * The side tabs of the contract page: parts that run on execution's data, the state history, the
 * signing order and the participants. Split from the page so each stays small and testable.
 */
import "../../registerLocales";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Button, Space, Steps, Tag, Timeline } from "antd";
import { HighlightOutlined, ScheduleOutlined } from "@ant-design/icons";
import { formatDate, formatDateTime } from "@/shared/lib/format";
import { initialsOf } from "@/shared/lib/initials";
import { Panel } from "@/shared/ui/Panel";
import { historyOf, lifecycleOf, type StageState } from "../../lib/lifecycle";
import { toMemberRows } from "../../lib/members";
import type { Contract } from "../../types";
import styles from "../../pages/ContractReviewPage.module.css";

import { RUNNING, type Names } from "./types";

/**
 * A part of CodeCash's contract that runs on execution's data (TV4): kept in its place, it says
 * what will be there and, once the contract is active, links to execution's page for it.
 */
export function RunningOnly({
  contract,
  text,
}: {
  contract: Contract;
  text: string;
}) {
  const { t } = useTranslation("contracts");
  const navigate = useNavigate();
  return (
    <Panel className={styles.tabPanel}>
      <div className={styles.panelBody} data-testid="running-only">
        <p className={styles.empty}>{text}</p>
        {RUNNING.has(contract.state) ? (
          <div>
            <Button
              icon={<ScheduleOutlined />}
              onClick={() =>
                navigate(
                  `/execution/contracts/${encodeURIComponent(contract.id)}`,
                )
              }
            >
              {t("detail.actions.execution")}
            </Button>
          </div>
        ) : null}
      </div>
    </Panel>
  );
}

const stepStatus: Record<StageState, "finish" | "process" | "wait"> = {
  DONE: "finish",
  CURRENT: "process",
  PENDING: "wait",
};

/** CodeCash's state history: the lifecycle as steps, then what happened, newest first. */
export function HistoryPanel({
  contract,
  names,
}: {
  contract: Contract;
  names: Names;
}) {
  const { t } = useTranslation("contracts");
  const { t: td } = useTranslation("domain");
  const { t: tc } = useTranslation("common");
  const cancelled = contract.state === "CANCELLED";
  return (
    <Space orientation="vertical" size={16} style={{ width: "100%" }}>
      <Panel className={styles.tabPanel}>
        <Steps
          size="small"
          responsive
          data-testid="lifecycle"
          items={lifecycleOf(contract).map((row) => ({
            title: t(`detail.lifecycle.${row.stage}`),
            status:
              cancelled && row.state === "CURRENT"
                ? "error"
                : stepStatus[row.state],
            content:
              cancelled && row.state === "CURRENT"
                ? t("detail.lifecycle.cancelled")
                : row.at
                  ? formatDate(row.at)
                  : undefined,
          }))}
        />
      </Panel>
      <Panel className={styles.tabPanel}>
        <div className={styles.panelBody}>
          <h2>{t("detail.history.title")}</h2>
          <Timeline
            data-testid="history"
            items={historyOf(contract).map((entry) => ({
              key: `${entry.kind}-${entry.at}`,
              content: (
                <>
                  <b>
                    {entry.kind === "CONFIRMED"
                      ? t("detail.history.CONFIRMED", {
                          party: td(`side.${entry.party}`),
                          version: entry.version,
                        })
                      : entry.kind === "CHANGES_REQUESTED"
                        ? t("detail.history.CHANGES_REQUESTED", {
                            reason: entry.reason,
                          })
                        : "role" in entry
                          ? t(`detail.history.${entry.kind}`, {
                              role: tc(`roles.${entry.role}.name`),
                            })
                          : t(`detail.history.${entry.kind}`)}
                  </b>
                  {"note" in entry && entry.note ? (
                    <div data-testid="history-note">
                      {t("detail.history.deviationNote", { note: entry.note })}
                    </div>
                  ) : null}
                  <div className={styles.duty}>
                    {[
                      formatDateTime(entry.at),
                      "name" in entry && entry.name
                        ? entry.name
                        : "userId" in entry
                          ? names.who(entry.userId)
                          : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                </>
              ),
            }))}
          />
        </div>
      </Panel>
    </Space>
  );
}

/**
 * Who signs and in which order (CodeCash's signing tab): one row per turn, with the role the
 * template gives it and its party. Signing itself, and each turn's progress, is the signing
 * service's (TV3); here a turn is ahead, waiting, or signed once the contract is active.
 */
export function SigningPanel({
  contract,
  names,
  onSign,
}: {
  contract: Contract;
  names: Names;
  onSign?: () => void;
}) {
  const { t } = useTranslation("contracts");
  const { t: tc } = useTranslation("common");
  const { t: td } = useTranslation("domain");
  const roles = contract.templateSnapshot?.signerRoles?.split(";") ?? [];
  const state =
    contract.state === "ACTIVE"
      ? "SIGNED"
      : contract.state === "AGREED" || contract.state === "SIGNING"
        ? "PENDING"
        : "AHEAD";
  return (
    <Panel className={styles.tabPanel}>
      <div className={styles.panelBody} data-testid="signing-panel">
        {contract.signers.length ? (
          <>
            <Space
              style={{ justifyContent: "space-between", width: "100%" }}
              wrap
            >
              <h2 style={{ margin: 0 }}>
                {t("detail.signing.title", { count: contract.signers.length })}
              </h2>
              {onSign ? (
                <Button
                  type="primary"
                  icon={<HighlightOutlined />}
                  onClick={onSign}
                >
                  {t("contractList.actions.signNow")}
                </Button>
              ) : null}
            </Space>
            <p className={styles.empty}>{t(`detail.signing.hint.${state}`)}</p>
            {contract.signers.map((signer, index) => (
              <div
                key={index}
                className={styles.person}
                data-testid="signing-turn"
              >
                <span className={styles.avatar}>{index + 1}</span>
                <div className={styles.personInfo}>
                  <b>{signer.userId ? names.who(signer.userId) : "—"}</b>
                  <div className={styles.personRole}>
                    {[
                      roles[index]
                        ? tc(`roles.${roles[index]}.name`)
                        : td(`side.${signer.party}`),
                      names.organizationOf(signer.party),
                    ].join(" · ")}
                  </div>
                </div>
                <Tag
                  color={
                    state === "SIGNED"
                      ? "success"
                      : state === "PENDING"
                        ? "processing"
                        : "default"
                  }
                >
                  {t(`detail.signing.state.${state}`)}
                </Tag>
              </div>
            ))}
          </>
        ) : (
          <p className={styles.empty}>{t("detail.signing.none")}</p>
        )}
      </div>
    </Panel>
  );
}

/** One row per member, with the role, the milestones they carry out or approve, and their turns. */
export function ParticipantRows({
  contract,
  names,
}: {
  contract: Contract;
  names: Names;
}) {
  const { t } = useTranslation("contracts");
  const { t: tc } = useTranslation("common");
  const { t: td } = useTranslation("domain");
  const rows = toMemberRows(contract.members);
  if (!rows.length)
    return <p className={styles.empty}>{t("detail.participants.none")}</p>;
  return (
    <>
      {rows.map((row) => {
        const turns = contract.signers
          .map((signer, index) => ({ signer, index }))
          .filter(({ signer }) => signer.userId === row.userId);
        const duties = [
          row.executes.length
            ? t("detail.participants.executes", {
                list: row.executes.map((no) => `MS${no}`).join(", "),
              })
            : null,
          row.approves.length
            ? t("detail.participants.approves", {
                list: row.approves.map((no) => `MS${no}`).join(", "),
              })
            : null,
        ].filter(Boolean);
        const who = names.who(row.userId);
        return (
          <div
            key={row.userId}
            className={styles.person}
            data-testid="review-member"
          >
            <span className={styles.avatar}>{initialsOf(who)}</span>
            <div className={styles.personInfo}>
              <b>{who}</b>
              <div className={styles.personRole}>
                {[
                  td(`side.${row.party}`),
                  names.organizationOf(row.party),
                ].join(" · ")}
              </div>
              {duties.length ? (
                <div className={styles.duty}>{duties.join(" · ")}</div>
              ) : null}
            </div>
            <Space size={4} wrap>
              {row.role ? (
                <Tag color="blue" style={{ margin: 0 }}>
                  {tc(`roles.${row.role}.name`, { defaultValue: row.role })}
                </Tag>
              ) : null}
              {turns.map(({ index }) => (
                <Tag key={index} color="purple" style={{ margin: 0 }}>
                  {t("detail.participants.step", { step: index + 1 })}
                </Tag>
              ))}
            </Space>
          </div>
        );
      })}
    </>
  );
}

import "../registerLocales";
import { DemoFillButton } from "@/shared/ui/DemoFillButton";
import { Alert, Button, Collapse, Input, Table, Tag } from "antd";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Trans, useTranslation } from "react-i18next";
import { useEvidenceTypes } from "../hooks/useCatalog";
import { Link, useNavigate, useParams } from "react-router-dom";
import { addVnd, compareVnd } from "@scw/contracts";
import { withPermission } from "@/shared/auth/Can";
import { AppPage } from "@/shared/layout/AppPage";
import { formatDate, formatDateTime, formatMoney } from "@/shared/lib/format";
import { Money } from "@/shared/ui/Money";
import { EditOutlined } from "@ant-design/icons";
import { MilestoneEditor } from "../components/MilestoneEditor";
import { ContractRulesPanel } from "../components/ContractRulesPanel";
import { RuleSetPanel } from "../components/RuleSetPanel";
import { GuideButton } from "@/features/milestones/components/GuideButton";
import { WizardStepper } from "../components/WizardStepper";
import { getContract } from "../api";
import { PageState } from "@/shared/ui/PageState";
import {
  capitalize,
  cx,
  dateToInputText,
  formatList,
  inputTextToDate,
} from "@/features/signing/lib/helpers";
import {
  toDigitization,
  type Digitization,
  type DigitizedMilestone,
  type SourceClause,
  type SourceClauseKind,
} from "../lib/digitize";
import { problemOf } from "../lib/draftForm";
import type { Contract } from "../types";
import shared from "@/features/signing/components/shared.module.css";
import "@/features/signing/signingTokens.css";
import styles from "./DigitizeReviewPage.module.css";

/**
 * Step 3 of the wizard: the terms read from the contract, cut into the milestones of the Data Pack
 * workflow of its type. Confirming locks them, creates the milestones and starts the signing order.
 *
 * BTL (ported from CodeCash): the milestones are the contract service's (`GET /contracts/{id}`,
 * edited with `PUT /contracts/{id}/milestones`); there is no text extraction (OCR is out of the
 * BTL), so nothing waits on it; the terms lock when the draft is sent for review, so confirming
 * returns to the contract. Digitising is done on the draft, before review, so the page is not a
 * step of signing's wizard (TV3, after agreement) and shows no stepper. Buyer drafters only
 * (`contracts:digitize`).
 */
function DigitizeReviewPage() {
  const { t } = useTranslation("contracts");
  const contractId = useParams().id ?? "";
  const digitization = useQuery({
    queryKey: ["contract", contractId],
    queryFn: () => getContract(contractId),
  });
  return (
    <AppPage
      active="contracts"
      // As on CodeCash: the guide beside the title, the steps of the contract's way into force.
      extra={<GuideButton topic="contracts" />}
      breadcrumb={[
        {
          label: digitization.data?.code ?? contractId,
          to: `/contracts/${contractId}`,
        },
        { label: t("digitize.breadcrumb.current") },
      ]}
    >
      {digitization.data ? (
        <Review
          key={digitization.data.version}
          contractId={contractId}
          contract={digitization.data}
          data={toDigitization(digitization.data)}
        />
      ) : digitization.isError &&
        // BR-A01: a contract the caller may not see is not found, never "forbidden".
        problemOf(digitization.error).code === "RECORD_NOT_FOUND" ? (
        <PageState kind="empty" title={t("review.notFound")} />
      ) : (
        <PageState
          kind={digitization.isError ? "error" : "loading"}
          onRetry={() => void digitization.refetch()}
        />
      )}
    </AppPage>
  );
}

export default withPermission(DigitizeReviewPage, "contracts:digitize");

function Review({
  contractId,
  contract,
  data,
}: {
  contractId: string;
  contract: Contract;
  data: Digitization;
}) {
  const { t } = useTranslation("contracts");
  const { t: td } = useTranslation("domain");
  // Registers the catalogue's document names (`domain:eventType.<code>`).
  useEvidenceTypes();
  const navigate = useNavigate();
  const pending = data.milestones.find(
    (m) => m.source === "NEEDS_CONFIRMATION",
  );
  const [deadlineText, setDeadlineText] = useState("");
  const [deadlineInvalid, setDeadlineInvalid] = useState(false);
  const [highlighted, setHighlighted] = useState<SourceClauseKind | null>(null);
  const [editing, setEditing] = useState(false);
  const total = addVnd(...data.milestones.map((m) => m.valueVnd));
  const totalMatches = compareVnd(total, data.contractValueVnd) === 0;
  // The terms lock on review (BR-A02), not here: confirming returns to the contract.
  const onConfirm = () => {
    if (data.locked) {
      void navigate(`/contracts/${contractId}`);
      return;
    }
    const dueDate = pending ? inputTextToDate(deadlineText) : null;
    if (dueDate === undefined) {
      setDeadlineInvalid(true);
      return;
    }
    setDeadlineInvalid(false);
    void navigate(`/contracts/${contractId}`);
  };

  return (
    <>
      {/* CodeCash's bar of the contract's way into force, at the clause review step. */}
      <WizardStepper current="REVIEW" />
      <div className={styles.layout} data-testid="digitization-milestones">
        <section className={cx(shared.card, styles.panel)}>
          <div className={styles.panelHeader}>
            <h2>
              {t("digitize.result.title", { count: data.milestones.length })}
            </h2>
            {!data.locked && !editing ? (
              <Button
                size="small"
                icon={<EditOutlined />}
                onClick={() => setEditing(true)}
                data-testid="digitize-edit"
              >
                {t("digitize.edit.open")}
              </Button>
            ) : null}
          </div>
          <Alert
            type={data.edited ? "warning" : "info"}
            showIcon
            style={{ marginBottom: 12 }}
            title={
              data.edited
                ? t("digitize.edit.editedBy", {
                    at: formatDateTime(data.edited.at),
                  })
                : t("digitize.edit.origin")
            }
          />
          {editing ? (
            <MilestoneEditor
              contract={contract}
              data={data}
              onDone={() => setEditing(false)}
            />
          ) : (
            <Table<DigitizedMilestone>
              rowKey="sequence"
              dataSource={data.milestones}
              pagination={false}
              tableLayout="auto"
              // Columns wrap to the card; only a narrow screen scrolls sideways.
              scroll={{ x: 720 }}
              onRow={(m) => ({
                tabIndex: 0,
                onClick: () => setHighlighted(m.sourceClause),
                onKeyDown: (event) => {
                  if (event.key === "Enter") setHighlighted(m.sourceClause);
                },
              })}
              columns={[
                {
                  key: "milestone",
                  title: t("digitize.result.columns.milestone"),
                  render: (_, m) => (
                    <>
                      <b>
                        {t("digitize.result.milestoneCode", { no: m.sequence })}
                      </b>{" "}
                      {td(`milestoneType.${m.type}`, { defaultValue: m.name })}
                    </>
                  ),
                },
                {
                  key: "value",
                  title: t("digitize.result.columns.value"),
                  render: (_, m) => (
                    <span style={{ whiteSpace: "nowrap" }}>
                      <Money value={m.valueVnd} context="full" /> (
                      {m.paymentPercent}%)
                    </span>
                  ),
                },
                {
                  key: "due",
                  title: t("digitize.result.columns.dueDate"),
                  render: (_, m) =>
                    m.dueDate
                      ? formatDate(m.dueDate)
                      : t("digitize.result.dueUnknown"),
                },
                {
                  key: "docs",
                  title: t("digitize.result.columns.documents"),
                  // Each document with the side that records it (older digitisations have no sides).
                  render: (_, m) =>
                    capitalize(
                      (
                        m.documents ??
                        m.eventTypes.map((eventType) => ({
                          eventType,
                          side: null,
                        }))
                      )
                        .map(({ eventType, side }) =>
                          side
                            ? t("digitize.result.documentBy", {
                                document: td(`eventType.${eventType}`),
                                side: td(`side.${side}`),
                              })
                            : td(`eventType.${eventType}`),
                        )
                        .join(", "),
                    ),
                },
                {
                  key: "approval",
                  title: t("digitize.result.columns.approval"),
                  render: (_, m) => {
                    const roles = m.approvalRoles ?? data.approvers;
                    return roles.length
                      ? roles
                          .map((role) => td(`approvalRole.${role}`))
                          .join(", ")
                      : t("digitize.result.noApproval");
                  },
                },
                {
                  key: "penalty",
                  title: t("digitize.result.columns.penalty"),
                  render: (_, m) =>
                    m.penalty
                      ? t(
                          m.penalty.graceDays === undefined
                            ? "digitize.result.penalty.RATE"
                            : "digitize.result.penalty.RATE_GRACE",
                          {
                            rate: m.penalty.ratePct,
                            cap: m.penalty.capPct,
                            grace: m.penalty.graceDays,
                          },
                        )
                      : t("digitize.result.penalty.NONE"),
                },
                {
                  key: "source",
                  title: t("digitize.result.columns.source"),
                  render: (_, m) => (
                    <Tag
                      style={{ margin: 0, whiteSpace: "nowrap" }}
                      color={
                        m.source === "NEEDS_CONFIRMATION"
                          ? "warning"
                          : "success"
                      }
                    >
                      {t(`digitize.result.sourceStatus.${m.source}`)}
                    </Tag>
                  ),
                },
              ]}
            />
          )}
          {pending ? (
            <div className={cx(shared.notice, styles.ambiguity)}>
              <b className={shared.noticeTitle}>
                {t("digitize.ambiguity.title", {
                  no: pending.sequence,
                  months: pending.relativeTermMonths ?? 0,
                })}
              </b>
              <span>{t("prepLite.digitize.ambiguityHint")}</span>
              <div className={styles.deadlineRow}>
                <label
                  htmlFor="milestone-deadline"
                  className={styles.deadlineLabel}
                >
                  {t("digitize.ambiguity.label", { no: pending.sequence })}
                  <DemoFillButton
                    testId="load-deadline-suggestion"
                    disabled={
                      data.locked ||
                      !!deadlineText.trim() ||
                      !data.suggestedDueDate
                    }
                    onClick={() => {
                      setDeadlineText(dateToInputText(data.suggestedDueDate));
                      setDeadlineInvalid(false);
                    }}
                  >
                    {t("digitize.ambiguity.loadSuggestion")}
                  </DemoFillButton>
                </label>
                <Input
                  id="milestone-deadline"
                  className={styles.deadlineInput}
                  value={deadlineText}
                  disabled={data.locked}
                  placeholder={t("digitize.ambiguity.placeholder", {
                    example: formatDate(new Date(2027, 0, 31)),
                  })}
                  aria-invalid={deadlineInvalid}
                  onChange={(event) => setDeadlineText(event.target.value)}
                />
                {deadlineInvalid ? (
                  <span role="alert" className={styles.deadlineError}>
                    {t("digitize.ambiguity.invalid")}
                  </span>
                ) : null}
              </div>
            </div>
          ) : null}
          <div className={styles.summary}>
            <div className={styles.summaryBox}>
              <div className={styles.summaryLabel}>
                {t("digitize.approvers.title")}
              </div>
              <b>
                {data.approvers.length
                  ? data.approvers
                      .map((role) => td(`approvalRole.${role}`))
                      .join(", ")
                  : t("digitize.approvers.none")}
              </b>
            </div>
            <div className={styles.summaryBox}>
              <div className={styles.summaryLabel}>
                {t("digitize.total.title")}
              </div>
              <b className={styles.tabular}>
                {t("digitize.total.value", {
                  value: formatMoney(total, "full"),
                })}
              </b>
              <div
                className={
                  totalMatches ? styles.totalMatch : styles.totalMismatch
                }
              >
                {totalMatches
                  ? t("prepLite.digitize.totalMatch")
                  : t("digitize.total.mismatch", {
                      value: formatMoney(data.contractValueVnd, "full"),
                    })}
              </div>
            </div>
          </div>
          <Collapse
            ghost
            size="small"
            items={[
              {
                key: "clauses",
                label: t("prepLite.digitize.sourceToggle"),
                children: (
                  <div className={styles.sourceBox}>
                    {data.clauses.map((clause) => (
                      <SourceClauseText
                        key={clause.kind}
                        clause={clause}
                        data={data}
                        highlighted={highlighted === clause.kind}
                      />
                    ))}
                  </div>
                ),
              },
            ]}
          />
          <div className={styles.footer}>
            <span className={styles.footerNote}>
              {data.locked
                ? t("prepLite.digitize.locked")
                : t("prepLite.digitize.lockNote")}
            </span>
            <Link
              to={`/contracts/${contractId}`}
              className={cx(shared.btnSecondary, styles.back)}
            >
              {t("digitize.footer.back")}
            </Link>
            <Button
              type="primary"
              size="small"
              disabled={editing}
              onClick={onConfirm}
              data-testid="digitize-confirm"
            >
              {data.locked
                ? t("digitize.footer.continue")
                : t("digitize.footer.confirm")}
            </Button>
          </div>
        </section>
      </div>
      <div className={cx(shared.card, styles.panel)} style={{ marginTop: 16 }}>
        {/* BTL: the rule set the contract follows, above CodeCash's own rules of the contract. */}
        <div style={{ marginBottom: 24 }}>
          <RuleSetPanel contract={contract} locked={data.locked} />
        </div>
        <ContractRulesPanel contractId={contractId} data={data} />
      </div>
    </>
  );
}

function SourceClauseText({
  clause,
  data,
  highlighted,
}: {
  clause: SourceClause;
  data: Digitization;
  highlighted: boolean;
}) {
  const { t } = useTranslation("contracts");
  const { t: td } = useTranslation("domain");
  // Registers the catalogue's document names (`domain:eventType.<code>`).
  useEvidenceTypes();
  const vnd = (value: string) =>
    t("digitize.source.vnd", { value: formatMoney(value, "full") });
  const delivery = data.milestones.find((m) => m.sourceClause === "DELIVERY");
  const penalised = data.milestones.find((m) => m.penalty);
  let values: Record<string, string | number> | null = null;
  switch (clause.kind) {
    case "TOTAL_VALUE":
      values = {
        value: vnd(data.contractValueVnd),
        milestones: data.milestones.length,
      };
      break;
    case "DELIVERY":
      if (delivery)
        values = {
          value: vnd(delivery.valueVnd),
          date: delivery.dueDate
            ? formatDate(delivery.dueDate)
            : t("digitize.result.dueUnknown"),
          documents: formatList(
            delivery.eventTypes.map((type) => td(`eventType.${type}`)),
          ),
        };
      break;
    case "LATE_PENALTY":
      if (penalised?.penalty)
        values = {
          rate: penalised.penalty.ratePct,
          cap: penalised.penalty.capPct,
        };
      break;
    case "APPROVALS":
      values = { approvers: data.requiredApprovals };
      break;
  }
  if (!values) return null;
  return (
    <div className={highlighted ? styles.clauseOn : styles.clause}>
      <div className={styles.clauseLocation}>
        {clause.page
          ? t("digitize.source.locationPage", {
              article: clause.article,
              page: clause.page,
            })
          : t("digitize.source.location", { article: clause.article })}
      </div>
      <Trans
        t={t}
        i18nKey={`digitize.source.clause.${clause.kind}`}
        values={values}
        components={{ mark: <mark className={styles.mark} /> }}
      />
      {clause.quote ? (
        <div className={styles.clauseLocation} data-testid="clause-quote">
          {t("digitize.source.quote", { quote: clause.quote })}
        </div>
      ) : null}
    </div>
  );
}

import { useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, App, Button, Collapse, Space, Table, Tag } from "antd";
import { EditOutlined } from "@ant-design/icons";
import { PageContainer } from "@scw/ui";
import { withPermission } from "@/shared/auth/Can";
import { AppPage } from "@/shared/layout/AppPage";
import { formatDecimalString } from "@/shared/lib/format";
import { Money } from "@/shared/ui/Money";
import { PageState } from "@/shared/ui/PageState";
import { getContract, putMilestones } from "../api";
import { MilestoneBuilder } from "../components/MilestoneBuilder";
import { RuleSetPanel } from "../components/RuleSetPanel";
import { formatDay } from "../lib/dates";
import {
  APPROVAL_ROLES,
  CLAUSE_ARTICLE,
  clauseOf,
  type SourceClauseKind,
} from "../lib/digitize";
import { listProblems, problemOf } from "../lib/draftForm";
import { useErrorText } from "../lib/errorText";
import { toMilestoneInputs } from "../lib/milestones";
import { isEditableDraft } from "../lib/states";
import type { Contract, Milestone } from "../types";
import styles from "./DigitizeReviewPage.module.css";

/**
 * Digitising a contract (ported from CodeCash `DigitizeReviewPage`): the milestones cut from the
 * workflow of its type, checked against the contract text and corrected by hand (BR-A03, BR-A04),
 * and the rule set it follows. The BTL has no text extraction, so the source clauses come from the
 * illustrative contract text. Buyer drafters only (`contracts:digitize`); from review on it is read-only.
 */
function DigitizeReviewPage() {
  const { t } = useTranslation("contracts");
  const { id = "" } = useParams();
  const contract = useQuery({
    queryKey: ["contract", id],
    queryFn: () => getContract(id),
  });
  return (
    <AppPage
      active="contracts"
      breadcrumb={[
        { label: t("breadcrumb.contracts"), to: "/contracts" },
        {
          label: contract.data?.code ?? id,
          to: `/contracts/${encodeURIComponent(id)}`,
        },
        { label: t("digitize.breadcrumb") },
      ]}
    >
      <PageContainer>
        {contract.data ? (
          <Review key={contract.data.version} contract={contract.data} />
        ) : contract.isError &&
          problemOf(contract.error).code === "RECORD_NOT_FOUND" ? (
          <PageState kind="empty" title={t("review.notFound")} />
        ) : (
          <PageState
            kind={contract.isError ? "error" : "loading"}
            onRetry={() => void contract.refetch()}
          />
        )}
      </PageContainer>
    </AppPage>
  );
}

function Review({ contract }: { contract: Contract }) {
  const { t } = useTranslation("contracts");
  const { t: td } = useTranslation("domain");
  const { message } = App.useApp();
  const errorText = useErrorText();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const locked = !isEditableDraft(contract.state);
  const [editing, setEditing] = useState(false);
  const [rows, setRows] = useState<Milestone[]>(contract.milestones);
  const [highlighted, setHighlighted] = useState<SourceClauseKind | null>(null);
  const reviewPath = `/contracts/${encodeURIComponent(contract.id)}`;

  const save = useMutation({
    mutationFn: () =>
      putMilestones(contract.id, contract.version, toMilestoneInputs(rows)),
    onSuccess: (saved) => {
      queryClient.setQueryData(["contract", contract.id], saved);
      void queryClient.invalidateQueries({ queryKey: ["contracts"] });
      void message.success(t("digitize.saved"));
    },
  });
  const problem = save.isError ? problemOf(save.error) : null;
  const edited = contract.milestones.some((m) => m.source === "EDITED");
  const approvers = APPROVAL_ROLES[contract.approvalPolicy];
  const penalty = (m: Milestone) =>
    m.latePenalty
      ? t("digitize.penalty.RATE_GRACE", {
          rate: contract.penaltyRatePct,
          cap: contract.maxPenaltyPct,
          grace: contract.graceDays,
        })
      : t("digitize.penalty.NONE");

  return (
    <Space orientation="vertical" size={16} style={{ width: "100%" }}>
      <section className={styles.panel} data-testid="digitization-milestones">
        <div className={styles.panelHeader}>
          <h2>{t("digitize.title", { count: contract.milestones.length })}</h2>
          {!locked && !editing ? (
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
          type={edited ? "warning" : "info"}
          showIcon
          title={edited ? t("digitize.edit.edited") : t("digitize.edit.origin")}
        />
        {problem ? (
          <Alert
            type="error"
            showIcon
            data-testid="digitize-error"
            title={errorText(problem.code)}
          />
        ) : null}

        {editing ? (
          <MilestoneBuilder
            value={rows}
            onChange={setRows}
            problems={listProblems(problem?.issues ?? [], "milestones")}
          >
            <Alert type="info" showIcon title={t("digitize.edit.notice")} />
            <MilestoneBuilder.Table />
            <MilestoneBuilder.Total />
            <Space wrap>
              <Button
                type="primary"
                loading={save.isPending}
                onClick={() =>
                  save.mutate(undefined, { onSuccess: () => setEditing(false) })
                }
                data-testid="digitize-save"
              >
                {t("digitize.edit.save")}
              </Button>
              <Button
                onClick={() => {
                  setRows(contract.milestones);
                  setEditing(false);
                  save.reset();
                }}
              >
                {t("digitize.edit.cancel")}
              </Button>
            </Space>
          </MilestoneBuilder>
        ) : (
          <Table<Milestone>
            rowKey="sequence"
            dataSource={contract.milestones}
            pagination={false}
            tableLayout="auto"
            // Columns wrap to the card; only a narrow screen scrolls sideways.
            scroll={{ x: 720 }}
            rowClassName={() => styles.row}
            onRow={(m) => ({
              tabIndex: 0,
              onClick: () => setHighlighted(clauseOf(m)),
              onKeyDown: (event) => {
                if (event.key === "Enter") setHighlighted(clauseOf(m));
              },
            })}
            columns={[
              {
                key: "milestone",
                title: t("digitize.columns.milestone"),
                render: (_, m) => (
                  <>
                    <b>{t("digitize.milestoneCode", { no: m.sequence })}</b>{" "}
                    {td(`milestoneType.${m.type}`, { defaultValue: m.name })}
                  </>
                ),
              },
              {
                key: "value",
                title: t("digitize.columns.value"),
                render: (_, m) => (
                  <span style={{ whiteSpace: "nowrap" }}>
                    <Money value={m.plannedVnd} context="full" /> (
                    {formatDecimalString(m.paymentPercent)}%)
                  </span>
                ),
              },
              {
                key: "due",
                title: t("digitize.columns.dueDate"),
                render: (_, m) => formatDay(m.dueDate),
              },
              {
                key: "docs",
                title: t("digitize.columns.documents"),
                render: (_, m) =>
                  (m.eventTypes ?? [])
                    .map((type) => td(`eventType.${type}`))
                    .join(", "),
              },
              {
                key: "approval",
                title: t("digitize.columns.approval"),
                render: (_, m) =>
                  m.approval === "CONTRACT" && approvers.length
                    ? approvers
                        .map((role) => td(`approvalRole.${role}`))
                        .join(", ")
                    : t("digitize.noApproval"),
              },
              {
                key: "penalty",
                title: t("digitize.columns.penalty"),
                render: (_, m) => penalty(m),
              },
              {
                key: "source",
                title: t("digitize.columns.source"),
                render: (_, m) => (
                  <Tag
                    style={{ margin: 0, whiteSpace: "nowrap" }}
                    color={m.source === "EDITED" ? "processing" : "success"}
                  >
                    {t(`digitize.source.${m.source}`)}
                  </Tag>
                ),
              },
            ]}
          />
        )}

        <MilestoneBuilder value={editing ? rows : contract.milestones}>
          <MilestoneBuilder.Summary
            approvalPolicy={contract.approvalPolicy}
            valueVnd={contract.valueVnd}
          />
        </MilestoneBuilder>

        <Collapse
          ghost
          size="small"
          items={[
            {
              key: "clauses",
              label: t("digitize.sourceToggle"),
              children: (
                <div className={styles.sourceBox} data-testid="source-clauses">
                  {(
                    [
                      "TOTAL_VALUE",
                      "LATE_PENALTY",
                      "DELIVERY",
                      "APPROVALS",
                    ] as const
                  ).map((kind) => (
                    <SourceClause
                      key={kind}
                      kind={kind}
                      contract={contract}
                      highlighted={highlighted === kind}
                    />
                  ))}
                </div>
              ),
            },
          ]}
        />

        <div className={styles.footer}>
          <span className={styles.footerNote}>
            {locked ? t("digitize.locked") : t("digitize.lockNote")}
          </span>
          <Link to={reviewPath} className={styles.back}>
            <Button>{t("digitize.back")}</Button>
          </Link>
          <Button
            type="primary"
            disabled={editing}
            onClick={() => navigate(reviewPath)}
            data-testid="digitize-continue"
          >
            {t("digitize.continue")}
          </Button>
        </div>
      </section>

      <section className={styles.panel}>
        <RuleSetPanel contract={contract} locked={locked} />
      </section>
    </Space>
  );
}

/** One clause of the illustrative contract text, with the values the milestones carry marked. */
function SourceClause({
  kind,
  contract,
  highlighted,
}: {
  kind: SourceClauseKind;
  contract: Contract;
  highlighted: boolean;
}) {
  const { t } = useTranslation("contracts");
  const { t: td } = useTranslation("domain");
  const vnd = (value: string) =>
    t("digitize.clause.vnd", { value: formatDecimalString(value) });
  const delivery = contract.milestones.find((m) => m.type === "DELIVERY");
  let values: Record<string, string | number> | null = null;
  switch (kind) {
    case "TOTAL_VALUE":
      values = {
        value: vnd(contract.valueVnd),
        milestones: contract.milestones.length,
      };
      break;
    case "DELIVERY":
      if (delivery)
        values = {
          value: vnd(delivery.plannedVnd),
          date: formatDay(delivery.dueDate),
          documents: (delivery.eventTypes ?? [])
            .map((type) => td(`eventType.${type}`))
            .join(", "),
        };
      break;
    case "LATE_PENALTY":
      values = {
        rate: contract.penaltyRatePct,
        cap: contract.maxPenaltyPct,
        grace: contract.graceDays,
      };
      break;
    case "APPROVALS":
      values = { approvers: APPROVAL_ROLES[contract.approvalPolicy].length };
      break;
  }
  if (!values) return null;
  return (
    <div
      className={highlighted ? styles.clauseOn : styles.clause}
      data-testid={`clause-${kind}`}
      data-highlighted={highlighted}
    >
      <div className={styles.clauseLocation}>
        {t("digitize.clause.location", { article: CLAUSE_ARTICLE[kind] })}
      </div>
      <Trans
        t={t}
        i18nKey={`digitize.clause.${kind}`}
        values={values}
        components={{ mark: <mark className={styles.mark} /> }}
      />
    </div>
  );
}

export default withPermission(DigitizeReviewPage, "contracts:digitize");

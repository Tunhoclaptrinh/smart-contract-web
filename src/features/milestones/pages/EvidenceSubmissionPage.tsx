import { useState, type DragEvent } from "react";
import { Alert, Button, Input, Select, Space, Tag } from "antd";
import { ApiError } from "@scw/api-client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useLocation, useParams } from "react-router-dom";
import { Can, usePermission, withPermission } from "@/shared/auth/Can";
import { useSession } from "@/shared/auth/session";
import { AppPage } from "@/shared/layout/AppPage";
import { PageState } from "@/shared/ui/PageState";
import { SideCard, SideSection } from "@/shared/ui/SidePanel";
import {
  approveMilestone,
  executionPath,
  executionQuery,
  getMilestone,
  listEvidence,
  refreshWorkflow,
  rejectMilestone,
  submitEvidence,
  type EvidenceInput,
  type InvoiceInput,
  type Milestone,
} from "../api";
import { AmountsPanel } from "../components/AmountsPanel";
import { ConditionsPanel } from "../components/ConditionsPanel";
import { EvidenceViewer } from "../components/EvidenceViewer";
import { InvoiceFormModal } from "../components/InvoiceFormModal";
import { MilestoneJourney } from "../components/MilestoneJourney";
import { PdfTile } from "../components/PdfTile";
import layout from "./ContractDetailPage.module.css";
import styles from "./EvidenceSubmissionPage.module.css";

export const evidenceOptions = (milestone: Milestone, side?: string) => [
  ...new Set(
    milestone.pending.flatMap((item) =>
      item.kind === "EVIDENCE" &&
      item.state === "BLOCKING" &&
      item.subject &&
      (!side || item.side === side)
        ? [item.subject]
        : [],
    ),
  ),
];

async function fileMetadata(
  file: File,
): Promise<Pick<EvidenceInput, "fileName" | "sha256" | "mediaType">> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    await file.arrayBuffer(),
  );
  return {
    fileName: file.name,
    sha256: Array.from(new Uint8Array(digest), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join(""),
    mediaType: file.type || "application/pdf",
  };
}

function EvidenceSubmissionPage() {
  const { t } = useTranslation(["execution", "domain"]);
  const { milestoneId, contractId = "", no } = useParams();
  const execution = useQuery({
    ...executionQuery(contractId),
    enabled: !!contractId,
  });
  const direct = useQuery({
    queryKey: ["execution-milestone", milestoneId],
    queryFn: ({ signal }) => getMilestone(milestoneId ?? "", signal),
    enabled: !!milestoneId,
  });
  const result = milestoneId ? direct : execution;
  const milestone = milestoneId
    ? direct.data
    : execution.data?.milestones.find((item) => String(item.sequence) === no);
  return (
    <AppPage
      active="executionTasks"
      breadcrumb={[
        { label: t("tasks"), to: "/tasks" },
        ...(milestone
          ? [{ label: t("contract"), to: executionPath(milestone.contractId) }]
          : []),
        {
          label: milestone
            ? `${milestone.sequence}. ${t(`domain:milestoneType.${milestone.name}`, { defaultValue: milestone.name })}`
            : t("actionWorkspace"),
        },
      ]}
    >
      {result.isPending && <PageState kind="loading" />}
      {result.isError && (
        <PageState
          kind={
            result.error instanceof ApiError && result.error.status === 404
              ? "notFound"
              : "error"
          }
          onRetry={() => void result.refetch()}
        />
      )}
      {result.isSuccess &&
        (milestone ? (
          <EvidenceWorkspace key={milestone.id} milestone={milestone} />
        ) : (
          <PageState kind="notFound" />
        ))}
    </AppPage>
  );
}

function EvidenceWorkspace({ milestone }: { milestone: Milestone }) {
  const { t } = useTranslation(["execution", "domain"]);
  const { hash } = useLocation();
  const { user } = useSession();
  const client = useQueryClient();
  const canSubmit = usePermission("evidence:submit");
  const side =
    user?.role === "SUPPLIER"
      ? "SUPPLIER"
      : user?.role === "LEGAL_REVIEWER"
        ? "BUYER"
        : undefined;
  const options = canSubmit && side ? evidenceOptions(milestone, side) : [];
  const locked = ["COMPLETED", "REJECTED", "PAYMENT_REQUESTED"].includes(
    milestone.status,
  );
  const mayApprove =
    !locked &&
    milestone.status === "WAITING_APPROVAL" &&
    milestone.pending.some(
      (item) =>
        item.kind === "APPROVAL" &&
        item.state === "BLOCKING" &&
        item.subject === user?.role,
    );
  const [selected, setSelected] = useState("");
  const [file, setFile] = useState<File>();
  const [invalidFile, setInvalidFile] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [editInvoice, setEditInvoice] = useState(false);
  const [note, setNote] = useState("");
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  }>();
  const eventType = options.includes(selected) ? selected : options[0];
  const recorded = useQuery({
    queryKey: ["milestone-evidence", milestone.id],
    queryFn: ({ signal }) => listEvidence(milestone.id, signal),
  });
  const errorText = (error: unknown) =>
    error instanceof ApiError
      ? t(`errors.${error.code}`, { defaultValue: t("actionUnexpectedError") })
      : t("actionUnexpectedError");
  const submission = useMutation({
    mutationFn: async ({
      file,
      eventType,
      invoice,
    }: {
      file: File;
      eventType: string;
      invoice?: InvoiceInput;
    }) =>
      submitEvidence(milestone.id, {
        eventType,
        ...(await fileMetadata(file)),
        ...(invoice && { invoice }),
      }),
    onSuccess: async () => {
      setEditInvoice(false);
      setFile(undefined);
      setFeedback({ type: "success", text: t("actionSubmitted") });
      await refreshWorkflow(client);
    },
  });
  const vote = useMutation({
    mutationFn: (kind: "approve" | "reject") =>
      kind === "approve"
        ? approveMilestone(milestone.id, note.trim() || undefined)
        : rejectMilestone(milestone.id, note.trim()),
    onSuccess: async (_result, kind) => {
      setNote("");
      setFeedback({
        type: "success",
        text: t(kind === "approve" ? "actionApproved" : "actionRejected"),
      });
      await refreshWorkflow(client);
    },
    onError: (error) => setFeedback({ type: "error", text: errorText(error) }),
  });
  const choose = (candidate?: File) => {
    if (!candidate) return;
    const invalid =
      candidate.size === 0 ||
      (candidate.type !== "application/pdf" &&
        !(candidate.type === "" && /\.pdf$/i.test(candidate.name)));
    setInvalidFile(invalid);
    setFile(invalid ? undefined : candidate);
    submission.reset();
  };
  const onDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setDragging(false);
    choose(event.dataTransfer.files[0]);
  };
  const send = (invoice?: InvoiceInput) => {
    if (file && eventType) submission.mutate({ file, eventType, invoice });
  };

  return (
    <div className={layout.page}>
      <MilestoneJourney
        milestone={milestone}
        current={hash === "#approval" ? "approval" : "evidence"}
      />
      {feedback && (
        <Alert type={feedback.type} showIcon title={feedback.text} />
      )}
      {submission.isError && !editInvoice && (
        <Alert type="error" showIcon title={errorText(submission.error)} />
      )}
      <div className={`${layout.grid} ${layout.workspaceGrid}`}>
        <SideCard>
          <SideSection title={t("submitEvidence")}>
            {!locked && eventType ? (
              <Space
                orientation="vertical"
                size="middle"
                style={{ width: "100%" }}
              >
                <Select
                  aria-label={t("evidenceType")}
                  value={eventType}
                  style={{ width: "100%" }}
                  onChange={(value) => {
                    setSelected(value);
                    setFile(undefined);
                    setInvalidFile(false);
                    submission.reset();
                  }}
                  options={options.map((value) => ({
                    value,
                    label: t(`condition.${value}`, {
                      defaultValue: t("condition.unknown"),
                    }),
                  }))}
                />
                <label
                  className={`${styles.dropzone} ${dragging ? styles.dropzoneActive : ""}`}
                  onDragOver={(event) => {
                    event.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={onDrop}
                >
                  <input
                    key={eventType}
                    className={styles.fileInput}
                    type="file"
                    accept=".pdf,application/pdf"
                    aria-label={t("choosePdf")}
                    onChange={(event) => {
                      choose(event.target.files?.[0]);
                      event.target.value = "";
                    }}
                  />
                  {t("choosePdf")}
                </label>
                {invalidFile && (
                  <Alert type="error" showIcon title={t("invalidPdf")} />
                )}
                {file && (
                  <div className={`${styles.file} ${styles.fileActive}`}>
                    <div className={styles.fileRow}>
                      <PdfTile variant="unsigned" />
                      <div
                        className={styles.fileInfo}
                        style={{ overflowWrap: "anywhere" }}
                      >
                        {file.name}
                      </div>
                      <button
                        type="button"
                        className={styles.textButton}
                        onClick={() => setFile(undefined)}
                      >
                        {t("removeFile")}
                      </button>
                    </div>
                  </div>
                )}
                <Alert type="info" showIcon title={t("evidenceMetadataOnly")} />
                <div className={styles.actions}>
                  <Button
                    type="primary"
                    disabled={!file}
                    loading={submission.isPending}
                    onClick={() =>
                      eventType === "INVOICE" ? setEditInvoice(true) : send()
                    }
                  >
                    {t(
                      eventType === "INVOICE"
                        ? "invoiceDetails"
                        : "submitEvidence",
                    )}
                  </Button>
                </div>
                <InvoiceFormModal
                  open={editInvoice}
                  plannedVnd={milestone.plannedVnd}
                  pending={submission.isPending}
                  error={
                    submission.isError ? errorText(submission.error) : undefined
                  }
                  onCancel={() => setEditInvoice(false)}
                  onSubmit={send}
                />
              </Space>
            ) : (
              <Alert
                type="info"
                showIcon
                title={t(
                  locked ? "errors.MILESTONE_LOCKED" : "noEvidenceToSubmit",
                )}
              />
            )}
          </SideSection>
          <SideSection title={t("recordedEvidence")}>
            {recorded.isPending && <PageState kind="loading" />}
            {recorded.isError && (
              <PageState kind="error" onRetry={() => void recorded.refetch()} />
            )}
            {recorded.data && (
              <Space orientation="vertical" style={{ width: "100%" }}>
                <EvidenceViewer records={recorded.data} />
              </Space>
            )}
          </SideSection>
          <Can permission="approvals:vote">
            {!locked && (
              <div id="approval">
                <SideSection title={t("approvalTitle")}>
                  <Space orientation="vertical" style={{ width: "100%" }}>
                    <Input.TextArea
                      aria-label={t("note")}
                      placeholder={t("note")}
                      maxLength={4000}
                      rows={3}
                      value={note}
                      onChange={(event) => setNote(event.target.value)}
                    />
                    <div className={styles.actions}>
                      <Button
                        danger
                        disabled={!note.trim() || vote.isPending}
                        loading={vote.isPending && vote.variables === "reject"}
                        onClick={() => vote.mutate("reject")}
                      >
                        {t("reject")}
                      </Button>
                      <Button
                        type="primary"
                        disabled={!mayApprove || vote.isPending}
                        loading={vote.isPending && vote.variables === "approve"}
                        onClick={() => vote.mutate("approve")}
                      >
                        {t("approve")}
                      </Button>
                    </div>
                  </Space>
                </SideSection>
              </div>
            )}
          </Can>
        </SideCard>
        <SideCard>
          <SideSection title={t("status.title")}>
            <Tag>{t(`status.${milestone.status}`)}</Tag>
          </SideSection>
          <AmountsPanel milestone={milestone} />
          <ConditionsPanel items={milestone.pending} />
        </SideCard>
      </div>
    </div>
  );
}

export default withPermission(EvidenceSubmissionPage, "contracts:read");

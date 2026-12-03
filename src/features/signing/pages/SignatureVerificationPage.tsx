import { useState, type DragEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Alert, Button, Select, Tag, Tooltip, Typography } from "antd";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router-dom";
import { downloadBlob } from "@scw/ui";
import { platform } from "@/shared/api/platform";
import { AppPage } from "@/shared/layout/AppPage";
import { useCurrentUser } from "@/shared/auth/session";
import { withPermission } from "@/shared/auth/Can";
import { ContractSideLayout } from "@/shared/ui/ContractSideLayout";
import { SideCard, SideSection } from "@/shared/ui/SidePanel";
import { formatDateTime } from "@/shared/lib/format";
import {
  getSigningSession,
  getSignatureVerification,
  startSignatureVerification,
  downloadSigningDocument,
  verifyPublicHash,
} from "../api";
import type { SigningSession } from "../transport";
import { SigningError } from "../components/SigningError";
import { cx } from "../lib/helpers";
import { SignatureCard } from "../components/SignatureCard";
import { getSigningSequence } from "../api/signingConfig.api";
import { demoContractTitle } from "@/features/contracts/lib/demo-contract-title";
import styles from "./SignatureVerificationPage.module.css";
import "../signingTokens.css";

export function SignatureVerificationPage() {
  const { t } = useTranslation("signing");
  const user = useCurrentUser();
  const navigate = useNavigate();
  const contractId = useParams().contractId ?? "";
  const list = useQuery({
    queryKey: ["signing", "sessions", user.id],
    queryFn: () =>
      platform.get<{ id: string; contractId: string; title: string }[]>(
        "/signing-sessions",
      ),
  });
  const session = useQuery({
    queryKey: ["signing", "verification-session", user.id, contractId],
    queryFn: () => getSigningSession(contractId),
    enabled: !!contractId,
  });
  return (
    <AppPage
      active="verify"
      breadcrumb={[
        { label: t("verify.breadcrumb.parent"), to: "/contracts" },
        { label: t("verify.breadcrumb.current", { code: contractId }) },
      ]}
    >
      <div className={styles.picker}>
        <Typography.Text strong>{t("verify.pick")}</Typography.Text>
        <Select
          showSearch
          optionFilterProp="label"
          className={styles.contractSelect}
          value={contractId || undefined}
          placeholder={t("verify.pick")}
          onChange={(id: string) =>
            void navigate(`/verify/${encodeURIComponent(id)}`)
          }
          options={list.data?.map((item) => ({
            value: item.contractId,
            label: `${demoContractTitle(item.title, item.contractId)} (${item.contractId})`,
          }))}
        />
      </div>
      <SigningError error={list.error ?? session.error} />
      {session.data ? (
        <ContractSideLayout contractId={session.data.contractId}>
          <VerificationDetails key={session.data.id} session={session.data} />
        </ContractSideLayout>
      ) : (
        <Alert
          type="info"
          title={t(contractId ? "btl.loading" : "btl.pickContract")}
        />
      )}
    </AppPage>
  );
}

function VerificationDetails({ session }: { session: SigningSession }) {
  const { t } = useTranslation("signing");
  const user = useCurrentUser();
  const navigate = useNavigate();
  const contract = useQuery({
    queryKey: ["signing", "verification-context", session.id, user.id],
    queryFn: () => getSigningSequence(session.id, user.id),
    retry: false,
  });
  const effective = contract.data?.contractState === "ACTIVE";
  const signed = session.steps.filter(
    (step) => step.status === "SIGNED",
  ).length;
  const [verificationId, setVerificationId] = useState<string>();
  const start = useMutation({
    mutationFn: () => startSignatureVerification(session.id),
    onSuccess: (result) => setVerificationId(result.id),
  });
  const result = useQuery({
    queryKey: ["signing", "verification", verificationId],
    queryFn: () => getSignatureVerification(verificationId!),
    enabled: !!verificationId,
    refetchInterval: (query) =>
      query.state.data?.status === "VERIFYING" ? 1000 : false,
  });
  const download = useMutation({
    mutationFn: async () =>
      downloadBlob(
        await downloadSigningDocument(session.documentId),
        `${session.contractId}.pdf`,
      ),
  });
  const exportResult = () =>
    downloadBlob(
      new Blob(
        [
          JSON.stringify(
            {
              sessionId: session.id,
              documentSha256: session.documentSha256,
              signatures: session.steps.map((step) => ({
                stepNo: step.stepNo,
                signerUserId: step.signerUserId,
                signedAt: step.signedAt,
                method: step.method,
                proof: step.proof ?? null,
              })),
              verification: result.data ?? null,
            },
            null,
            2,
          ),
        ],
        { type: "application/json" },
      ),
      `verification-${session.contractId}.json`,
    );
  return (
    <SideCard>
      <SideSection>
        <div className={cx(styles.banner, !effective && styles.bannerOpen)}>
          <span className={styles.bannerIcon} aria-hidden="true">
            {effective ? "✓" : "!"}
          </span>
          <div>
            <b className={styles.bannerTitle}>
              {effective && contract.data?.effectiveAt
                ? t("verify.banner.EFFECTIVE.title", {
                    dateTime: formatDateTime(contract.data.effectiveAt),
                  })
                : t(
                    signed === session.steps.length
                      ? "parity.activationPending"
                      : "verify.banner.INCOMPLETE.title",
                  )}
            </b>
            <div className={styles.bannerBody}>
              {effective
                ? t("parity.effectiveBody")
                : t("verify.banner.INCOMPLETE.body", {
                    signed,
                    total: session.steps.length,
                  })}
            </div>
          </div>
        </div>
        <Alert
          style={{ marginBlock: 12 }}
          type={
            result.data?.status === "VERIFIED"
              ? "success"
              : result.data?.status === "REJECTED"
                ? "error"
                : "info"
          }
          title={t(`btl.verification.${result.data?.status ?? "NOT_CHECKED"}`, {
            defaultValue: t("btl.unknownStatus"),
          })}
        />
        <SigningError error={start.error ?? result.error ?? download.error} />
        {result.data?.reason ? (
          <Alert
            type="warning"
            title={t(`errors.${result.data.reason}`, {
              defaultValue: t("btl.verificationFailed"),
            })}
          />
        ) : null}
        <div className={styles.actions}>
          <Tooltip title={t("localProof.notice")}>
            <Tag className={styles.proofTag} tabIndex={0}>
              {t("lite.simulatedTag")}
            </Tag>
          </Tooltip>
          <Button
            type="primary"
            loading={start.isPending || result.data?.status === "VERIFYING"}
            onClick={() => start.mutate()}
          >
            {t("btl.runVerification")}
          </Button>
          <Button
            onClick={() => download.mutate()}
            loading={download.isPending}
          >
            {t("btl.downloadPdf")}
          </Button>
          <Button onClick={exportResult}>{t("localProof.export")}</Button>
          {effective ? (
            <Button
              color="green"
              variant="solid"
              onClick={() =>
                void navigate(
                  `/execution/contracts/${encodeURIComponent(session.contractId)}`,
                )
              }
            >
              {t("verify.banner.action")}
            </Button>
          ) : null}
        </div>
      </SideSection>
      <SideSection title={t("verify.signatures.title")}>
        <div className={styles.signatures} data-testid="verification-layout">
          {session.steps.map((step) => (
            <SignatureCard
              key={step.stepNo}
              step={step}
              verification={result.data}
              documentHash={session.documentSha256}
            />
          ))}
        </div>
      </SideSection>
      <SideSection title={t("btl.evidence")}>
        <Typography.Paragraph copyable>
          {session.documentSha256}
        </Typography.Paragraph>
        <p>
          {t("btl.contentIntact")}:{" "}
          {result.data?.evidence
            ? t(result.data.evidence.contentIntact ? "btl.yes" : "btl.no")
            : t("btl.noData")}
        </p>
        <p>
          {t("btl.revocationChecked")}:{" "}
          {result.data?.evidence
            ? t(result.data.evidence.revocationChecked ? "btl.yes" : "btl.no")
            : t("btl.noData")}
        </p>
        <p>
          {t("btl.timestampChecked")}:{" "}
          {result.data?.evidence
            ? t(result.data.evidence.timestampVerified ? "btl.yes" : "btl.no")
            : t("btl.noData")}
        </p>
      </SideSection>
      <FileCheck />
    </SideCard>
  );
}

export async function verifyPdfFile(file: File) {
  if (file.size > 20 * 1024 * 1024) throw new Error("FILE_TOO_LARGE");
  const bytes = await file.arrayBuffer();
  if (new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-")
    throw new Error("PDF_REQUIRED");
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  const hash = Array.from(digest, (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  return verifyPublicHash(hash);
}

export function FileCheck() {
  const { t } = useTranslation("signing");
  const [dragging, setDragging] = useState(false);
  const check = useMutation({ mutationFn: verifyPdfFile });
  const run = (file?: File) => {
    if (file) check.mutate(file);
  };
  const onDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setDragging(false);
    run(event.dataTransfer.files[0]);
  };
  return (
    <SideSection title={t("verify.check.title")}>
      <div className={styles.checkDescription}>{t("btl.fileCheckHint")}</div>
      <label
        className={cx(styles.dropzone, dragging && styles.dropzoneOn)}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <input
          type="file"
          accept=".pdf,application/pdf"
          className={styles.fileInput}
          aria-label={t("verify.check.aria")}
          onChange={(event) => {
            run(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
        {t("verify.check.dropzone")}
      </label>
      {check.isError ? (
        <Alert
          type="error"
          title={t(
            check.error.message === "FILE_TOO_LARGE"
              ? "btl.fileTooLarge"
              : "btl.fileCheckFailed",
          )}
        />
      ) : null}
      {check.isPending ? (
        <p role="status">{t("verify.check.checking")}</p>
      ) : check.data ? (
        <Alert
          type={check.data.status === "VALID" ? "success" : "warning"}
          title={t(`btl.public.${check.data.status}`, {
            defaultValue: t("btl.unknownStatus"),
          })}
          description={t("localProof.notice")}
        />
      ) : null}
    </SideSection>
  );
}

export default withPermission(SignatureVerificationPage, "signing:verify");

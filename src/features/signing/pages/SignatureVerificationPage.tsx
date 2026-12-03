import { useState, type DragEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Select, Tag, Tooltip, Typography } from "antd";
import { useTranslation } from "react-i18next";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { downloadBlob } from "@scw/ui";
import { withPermission } from "@/shared/auth/Can";
import { AppPage } from "@/shared/layout/AppPage";
import { formatDateTime } from "@/shared/lib/format";
import { PageState } from "@/shared/ui/PageState";
import { SideCard, SideSection } from "@/shared/ui/SidePanel";
import { TechnicalDetails } from "@/shared/ui/TechnicalInfo";
import {
  checkFile,
  getSigningSession,
  getVerification,
  listSigningSessions,
  signingKeys,
} from "../api";
import { ContractSideLayout } from "../components/ContractSideLayout";
import { cx, formatMonthYear, isCertificateExpired } from "../lib/helpers";
import { toneClass } from "../lib/tone";
import { SigningError } from "../components/SigningError";
import type {
  FileCheckResult,
  SigningVerificationResult,
  VerifiedSignature,
} from "../types";
import shared from "../components/shared.module.css";
import "../signingTokens.css";
import styles from "./SignatureVerificationPage.module.css";

function SignatureVerificationScreen() {
  const { t } = useTranslation("signing");
  const navigate = useNavigate();
  const routeId = useParams().contractId;
  const contractId = routeId ?? "";
  const client = useQueryClient();
  const [verificationRound, setVerificationRound] = useState(0);
  const verificationKey = [
    ...signingKeys.verification(contractId),
    verificationRound,
  ];

  const list = useQuery({
    queryKey: signingKeys.list(),
    queryFn: ({ signal }) => listSigningSessions(signal),
  });
  const sessions = list.data ?? [];

  const verification = useQuery({
    queryKey: verificationKey,
    queryFn: () =>
      getVerification(
        contractId,
        client.getQueryData<SigningVerificationResult>(verificationKey)
          ?.verificationId,
        client.getQueryData<SigningVerificationResult>(verificationKey)
          ?.documentSha256,
      ),
    enabled: !!routeId,
    retry: false,
    refetchInterval: (query) =>
      query.state.data?.verificationStatus === "VERIFYING" ? 1000 : false,
  });

  if (!routeId && list.data) {
    const first = sessions.find((s) => s.status === "COMPLETED") ?? sessions[0];
    if (first) {
      return (
        <Navigate
          to={`/verify/${encodeURIComponent(first.contractId)}`}
          replace
        />
      );
    }
  }

  return (
    <AppPage
      active="verify"
      breadcrumb={[
        { label: t("verify.breadcrumb.parent"), to: "/contracts" },
        {
          label: t("verify.breadcrumb.current", {
            code: verification.data?.contractCode ?? contractId,
          }),
        },
      ]}
    >
      <div className={styles.picker}>
        <Typography.Text strong>{t("verify.pick")}</Typography.Text>
        <Select
          showSearch
          optionFilterProp="label"
          className={styles.contractSelect}
          value={routeId}
          onChange={(id: string) =>
            navigate(`/verify/${encodeURIComponent(id)}`)
          }
          options={sessions.map((s) => ({
            value: s.contractId,
            label: `${s.title} (${s.contractId})`,
          }))}
          data-testid="verify-contract"
        />
      </div>
      {routeId ? (
        <Button
          loading={verification.isFetching}
          onClick={() => setVerificationRound((round) => round + 1)}
          data-testid="verification-start"
        >
          {t("btl.runVerification")}
        </Button>
      ) : null}
      {verification.data ? (
        <ContractSideLayout contractId={contractId}>
          <SigningError error={verification.data.verificationError} />
          <Verification contractId={contractId} result={verification.data} />
        </ContractSideLayout>
      ) : routeId ? (
        <PageState
          kind={verification.isError ? "error" : "loading"}
          onRetry={() => void verification.refetch()}
        />
      ) : (
        <PageState
          kind={list.isError ? "error" : list.data ? "empty" : "loading"}
          title={t("verify.empty")}
          onRetry={() => void list.refetch()}
        />
      )}
    </AppPage>
  );
}

export default withPermission(SignatureVerificationScreen, "signing:verify");

function Verification({
  contractId,
  result,
}: {
  contractId: string;
  result: SigningVerificationResult;
}) {
  const { t } = useTranslation("signing");
  const navigate = useNavigate();

  const download = useMutation({
    mutationFn: async () => {
      const session = await getSigningSession(contractId);
      return {
        contractId: session.contractId,
        sessionId: session.id,
        documentId: session.documentId,
        documentSha256: session.documentSha256,
        status: session.status,
        steps: session.steps,
        verification: result,
      };
    },
    onSuccess: (data) =>
      downloadBlob(
        new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
        `signatures-${contractId}.json`,
      ),
  });

  const validCount = result.signatures.filter(
    (signature) => signature.status === "VALID",
  ).length;
  const effective = result.effectiveAt !== null;

  return (
    <SideCard>
      <SideSection>
        <div className={cx(styles.banner, !effective && styles.bannerOpen)}>
          <span className={styles.bannerIcon} aria-hidden="true">
            {effective ? "✓" : "!"}
          </span>
          <div>
            {effective && result.effectiveAt ? (
              <>
                <b className={styles.bannerTitle}>
                  {t("verify.banner.EFFECTIVE.title", {
                    dateTime: formatDateTime(result.effectiveAt),
                  })}
                </b>
                <div className={styles.bannerBody}>
                  {t("verify.banner.EFFECTIVE.body", {
                    count: result.milestonesOpened,
                  })}
                </div>
              </>
            ) : (
              <>
                <b className={styles.bannerTitle}>
                  {t("verify.banner.INCOMPLETE.title")}
                </b>
                <div className={styles.bannerBody}>
                  {t("verify.banner.INCOMPLETE.body", {
                    signed: validCount,
                    total: result.stepCount,
                  })}
                </div>
              </>
            )}
          </div>
        </div>
        {result.certificateStatus === "NOT_CHECKED" ? (
          <Alert
            type="info"
            showIcon
            title={t("btl.certificateStates.NOT_CHECKED")}
          />
        ) : null}
        {download.isError ? (
          <Alert type="error" title={t("errors.UNKNOWN")} />
        ) : null}
        <div className={styles.actions}>
          <Tooltip title={t("localProof.notice")}>
            <Tag variant="filled" tabIndex={0} className={styles.proofTag}>
              {t("lite.simulatedTag")}
            </Tag>
          </Tooltip>
          <Button
            onClick={() => download.mutate()}
            loading={download.isPending}
            data-testid="verify-export"
          >
            {t("localProof.export")}
          </Button>
          {effective ? (
            <Button
              color="green"
              variant="solid"
              onClick={() =>
                navigate(`/contracts/${encodeURIComponent(contractId)}`)
              }
            >
              {t("verify.banner.action")}
            </Button>
          ) : null}
        </div>
      </SideSection>

      <SideSection title={t("verify.signatures.title")}>
        <div className={styles.signatures} data-testid="verification-layout">
          {result.signatures.map((signature) => (
            <SignatureCard
              key={signature.stepNo}
              signature={signature}
              certificateStatus={result.certificateStatus}
            />
          ))}
        </div>
      </SideSection>

      <FileCheckSection />
    </SideCard>
  );
}

function SignatureCard({
  signature,
  certificateStatus,
}: {
  signature: VerifiedSignature;
  certificateStatus?: SigningVerificationResult["certificateStatus"];
}) {
  const { t } = useTranslation("signing");
  const hasExpiry =
    signature.certExpiryMonth > 0 && signature.certExpiryYear > 0;
  const expiry = formatMonthYear(
    signature.certExpiryMonth,
    signature.certExpiryYear,
  );
  const expired =
    hasExpiry &&
    isCertificateExpired(signature.certExpiryMonth, signature.certExpiryYear);
  const valid = signature.status === "VALID";
  const external = signature.status === "UNVERIFIED";
  const problems = [
    certificateStatus === "REVOKED" ? t("errors.CERTIFICATE_REVOKED") : null,
    certificateStatus === "EXPIRED" ? t("errors.CERTIFICATE_EXPIRED") : null,
    expired ? t("verify.signatures.certificateExpired", { expiry }) : null,
    external || signature.contentIntact
      ? null
      : t("verify.signatures.contentChanged"),
  ].filter(Boolean);
  const status = (
    <span
      className={cx(
        shared.pill,
        styles.cardStatus,
        valid
          ? styles.statusValid
          : external
            ? styles.statusExternal
            : styles.statusInvalid,
      )}
      tabIndex={signature.certificateTrusted === false ? 0 : undefined}
    >
      {t(`verify.signatures.status.${signature.status}`)}
    </span>
  );

  return (
    <div className={cx(toneClass(signature.stepNo), styles.card)}>
      <div className={styles.cardHead}>
        <span className={styles.cardNumber}>{signature.stepNo}</span>
        <b>
          {t("verify.signatures.signer", {
            person: signature.signerName,
            party: t(`party.${signature.party}`),
          })}
        </b>
        {signature.certificateTrusted === false ? (
          <Tooltip title={t("localProof.untrusted")}>{status}</Tooltip>
        ) : (
          status
        )}
      </div>
      <div className={styles.cardMeta}>
        {t("lite.verifyMeta", {
          dateTime: formatDateTime(signature.signedAt),
          method: t(`method.${signature.method}.name`),
        })}
      </div>
      {problems.length ? (
        <div className={styles.problem}>{problems.join(" · ")}</div>
      ) : null}
      {external ? (
        <div className={styles.note}>{t("localProof.unverifiedContent")}</div>
      ) : null}
      <TechnicalDetails
        items={[
          {
            key: "certificate",
            label: t("parity.certificateTitle"),
            value: certificateStatus
              ? t(`btl.certificateStates.${certificateStatus}`)
              : t("btl.certificateStates.NOT_CHECKED"),
          },
          {
            key: "key",
            label: t("localProof.key"),
            value: signature.keyFingerprint ? (
              <Typography.Text copyable style={{ overflowWrap: "anywhere" }}>
                {signature.keyFingerprint}
              </Typography.Text>
            ) : null,
          },
          {
            key: "basis",
            label: t("localProof.basisLabel"),
            value: signature.keyFingerprint
              ? t(
                  `localProof.basis.${signature.proofBasis ?? "TERMS_SNAPSHOT"}`,
                )
              : null,
          },
        ]}
      />
    </div>
  );
}

export function FileCheckSection() {
  const { t } = useTranslation("signing");
  const [dragging, setDragging] = useState(false);
  const check = useMutation<FileCheckResult, unknown, File>({
    mutationFn: (file) => checkFile(file),
  });

  const run = (file: File | undefined) => {
    if (file) check.mutate(file);
  };
  const onDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setDragging(false);
    run(event.dataTransfer.files[0]);
  };

  const outcome = check.data?.outcome;

  return (
    <SideSection title={t("verify.check.title")}>
      <div className={styles.checkDescription}>{t("lite.checkHint")}</div>
      <SigningError error={check.error} />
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
      {check.isPending || outcome ? (
        <div role="status">
          {check.isPending ? (
            <span className={styles.checkResult}>
              {t("verify.check.checking")}
            </span>
          ) : outcome ? (
            <span
              className={cx(
                styles.checkResult,
                outcome === "VALID" ? styles.good : styles.bad,
              )}
            >
              {outcome === "VALID"
                ? t("btl.publicMatched")
                : t(`verify.check.result.${outcome}`)}
            </span>
          ) : null}
        </div>
      ) : null}
    </SideSection>
  );
}

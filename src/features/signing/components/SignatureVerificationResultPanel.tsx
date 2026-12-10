import { useMutation } from "@tanstack/react-query";
import { Alert, Button, Tag, Tooltip, Typography } from "antd";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { downloadBlob } from "@scw/ui";
import { formatDateTime } from "@/shared/lib/format";
import { SideCard, SideSection } from "@/shared/ui/SidePanel";
import { TechnicalDetails } from "@/shared/ui/TechnicalInfo";
import { getSigningSession } from "../api";
import { cx, formatMonthYear, isCertificateExpired } from "../lib/helpers";
import { toneClass } from "../lib/tone";
import type { SigningVerificationResult, VerifiedSignature } from "../types";
import shared from "./shared.module.css";
import styles from "./SignatureVerificationResultPanel.module.css";

export function SignatureVerificationResultPanel({
  contractId,
  result,
  checked,
  checking,
}: {
  contractId: string;
  result: SigningVerificationResult;
  checked: boolean;
  checking: boolean;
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
        {!checked ? (
          <Alert
            type="info"
            showIcon
            title={t(
              checking ? "verify.check.checking" : "verify.check.awaiting",
            )}
          />
        ) : (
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
        )}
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
  const checkedCertificate =
    certificateStatus && certificateStatus !== "NOT_CHECKED"
      ? certificateStatus
      : undefined;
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
      tabIndex={
        checkedCertificate && signature.certificateTrusted === false
          ? 0
          : undefined
      }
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
        {checkedCertificate && signature.certificateTrusted === false ? (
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
            value: checkedCertificate
              ? t(`btl.certificateStates.${checkedCertificate}`)
              : null,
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

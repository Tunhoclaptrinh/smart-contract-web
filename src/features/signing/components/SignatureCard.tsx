import { Tooltip, Typography } from "antd";
import { useTranslation } from "react-i18next";
import { formatDateTime } from "@/shared/lib/format";
import { TechnicalDetails } from "@/shared/ui/TechnicalInfo";
import type { SigningStep, Verification } from "../transport";
import { cx } from "../lib/helpers";
import { toneClass } from "../lib/tone";
import shared from "./shared.module.css";
import styles from "../pages/SignatureVerificationPage.module.css";

export function signatureCheck(step: SigningStep, verification?: Verification) {
  const proof = verification?.evidence?.signatures.find(
    (entry) =>
      entry.stepNo === step.stepNo && entry.signerUserId === step.signerUserId,
  );
  return proof
    ? proof.cryptoValid &&
      verification?.evidence?.contentIntact &&
      verification.evidence.certificateStatus !== "EXPIRED" &&
      verification.evidence.certificateStatus !== "REVOKED"
      ? "VALID"
      : "INVALID"
    : "UNVERIFIED";
}

/** CodeCash signature card: identity, check badge, signing metadata, problems and expandable proof. */
export function SignatureCard({
  step,
  verification,
  documentHash,
}: {
  step: SigningStep;
  verification?: Verification;
  documentHash: string;
}) {
  const { t } = useTranslation("signing");
  const status = signatureCheck(step, verification);
  const valid = status === "VALID";
  const external = status === "UNVERIFIED";
  const untrusted = verification?.evidence?.mode === "SIMULATED";
  const problems = [
    verification?.evidence && !verification.evidence.contentIntact
      ? t("verify.signatures.contentChanged")
      : null,
    verification?.evidence?.certificateStatus === "EXPIRED"
      ? t("errors.CERTIFICATE_EXPIRED")
      : null,
    verification?.evidence?.certificateStatus === "REVOKED"
      ? t("errors.CERTIFICATE_REVOKED")
      : null,
  ].filter(Boolean);
  const badge = (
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
      tabIndex={untrusted ? 0 : undefined}
    >
      {t(`verify.signatures.status.${status}`)}
    </span>
  );
  return (
    <div className={cx(toneClass(step.stepNo), styles.card)}>
      <div className={styles.cardHead}>
        <span className={styles.cardNumber}>{step.stepNo}</span>
        <b>
          {t("verify.signatures.signer", {
            person: step.signerName,
            party: t(`party.${step.party}`),
          })}
        </b>
        {untrusted ? (
          <Tooltip title={t("localProof.untrusted")}>{badge}</Tooltip>
        ) : (
          badge
        )}
      </div>
      <div className={styles.cardMeta}>
        {step.signedAt
          ? t("lite.verifyMeta", {
              dateTime: formatDateTime(step.signedAt),
              method: step.method
                ? t(`method.${step.method}.name`)
                : t("btl.noData"),
            })
          : t("btl.notSigned")}
      </div>
      <div className={styles.note}>
        {t("btl.certificateStatus", {
          status: t(
            `btl.certificateStates.${verification?.evidence?.certificateStatus ?? "UNKNOWN"}`,
            { defaultValue: t("btl.certificateStates.UNKNOWN") },
          ),
        })}
      </div>
      {problems.length ? (
        <div className={styles.problem}>{problems.join(" · ")}</div>
      ) : null}
      {external ? (
        <div className={styles.note}>{t("parity.proofNotChecked")}</div>
      ) : null}
      <TechnicalDetails
        items={[
          {
            key: "key",
            label: t("localProof.key"),
            value: step.proof?.keyFingerprint ? (
              <Typography.Text copyable style={{ overflowWrap: "anywhere" }}>
                {step.proof.keyFingerprint}
              </Typography.Text>
            ) : (
              t("btl.noData")
            ),
          },
          {
            key: "basis",
            label: t("localProof.basisLabel"),
            value:
              step.proof?.payload?.documentSha256 === documentHash
                ? t("localProof.basis.DOCUMENT_BYTES")
                : t("btl.noData"),
          },
          {
            key: "certificate",
            label: t("parity.certificateExpiry"),
            value: t("btl.noData"),
          },
        ]}
      />
    </div>
  );
}

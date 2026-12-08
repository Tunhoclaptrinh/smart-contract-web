import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Input, Spin } from "antd";
import {
  CheckCircleFilled,
  ClockCircleOutlined,
  MobileOutlined,
  ReloadOutlined,
  UsbOutlined,
} from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import {
  approveSigningDevice,
  getDeviceChallenge,
  getSigningSession,
} from "../api";
import { SigningError } from "../components/SigningError";
import { DEVICE_CODE_LENGTH, isDeviceCode } from "../lib/ui";
import { useCurrentUser } from "@/shared/auth/session";
import { formatDateTime } from "@/shared/lib/format";
import { TrackingCode } from "@/shared/ui/TechnicalInfo";
import styles from "./DevicePanel.module.css";
import { formatCountdown } from "../lib/helpers";
import { demoContractTitle } from "@/features/contracts/lib/demo-contract-title";
import { signerDisplayName } from "../lib/signer-display-name";

export function ChallengeDevicePanel({
  sessionId,
  stepNo,
  variant = "page",
  expectedTransactionId,
}: {
  sessionId: string;
  stepNo: number;
  variant?: "page" | "dock";
  expectedTransactionId?: string;
}) {
  const { t } = useTranslation("signing");
  const user = useCurrentUser();
  const client = useQueryClient();
  const [input, setInput] = useState<{ transaction: string; code: string }>();
  const [insertedToken, setInsertedToken] = useState<string>();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const session = useQuery({
    queryKey: ["signing", "device-session", user.id, sessionId],
    queryFn: ({ signal }) => getSigningSession(sessionId, signal),
    refetchInterval: (query) =>
      query.state.data?.status === "IN_PROGRESS" &&
      query.state.data.steps.some(
        (step) => step.stepNo === stepNo && step.status === "CURRENT",
      )
        ? 3000
        : false,
  });
  const step = session.data?.steps.find(
    (candidate) => candidate.stepNo === stepNo,
  );
  const mine = step?.signerUserId === user.id;
  const signed = mine && step?.status === "SIGNED";
  const currentTurn =
    mine &&
    step?.status === "CURRENT" &&
    session.data?.status === "IN_PROGRESS";
  const challenge = useQuery({
    queryKey: [
      "signing",
      "challenge",
      user.id,
      sessionId,
      stepNo,
      expectedTransactionId,
    ],
    queryFn: ({ signal }) => getDeviceChallenge(sessionId, stepNo, signal),
    enabled: currentTurn,
    retry: false,
    refetchInterval: (query) =>
      query.state.error ||
      ["REJECTED", "EXPIRED"].includes(query.state.data?.status ?? "")
        ? false
        : 3000,
  });
  const transaction = challenge.data?.transactionId ?? `${sessionId}:${stepNo}`;
  const code = input?.transaction === transaction ? input.code : "";
  const wrongRequest = Boolean(
    expectedTransactionId &&
    challenge.data &&
    challenge.data.status !== "PENDING_PROVIDER" &&
    expectedTransactionId !== challenge.data.transactionId,
  );
  const approve = useMutation({
    mutationFn: (decision: "APPROVE" | "REJECT") =>
      approveSigningDevice(sessionId, stepNo, {
        decision,
        transactionId: challenge.data?.transactionId,
        code: decision === "APPROVE" && code ? code : undefined,
      }),
    onSuccess: () => setInput(undefined),
    onSettled: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ["signing"] }),
        client.invalidateQueries({
          queryKey: ["signing-device", "inbox", user.id],
        }),
      ]);
    },
  });
  const expired =
    challenge.data?.status === "EXPIRED" ||
    (challenge.data?.status === "PENDING" &&
      !!challenge.data.expiresAt &&
      Date.parse(challenge.data.expiresAt) <= now);
  const pending =
    challenge.isSuccess &&
    challenge.data.status === "PENDING" &&
    !expired &&
    currentTurn &&
    !wrongRequest;
  const mode = challenge.data?.confirmationMode;
  const appApproval = mode === "APP_APPROVAL";
  const approved = challenge.data?.status === "APPROVED";
  const usb = challenge.data?.method === "USB_TOKEN";
  const needsToken = usb && insertedToken !== transaction;
  const next = signed
    ? session.data?.steps.find(
        (entry) => entry.stepNo > stepNo && entry.status !== "SIGNED",
      )
    : null;
  return (
    <section
      className={styles.device}
      data-variant={variant}
      data-confirmation-mode={mode}
      data-testid="device-panel"
    >
      <header className={styles.bar}>
        {usb ? <UsbOutlined /> : <MobileOutlined />}
        <b>
          {challenge.data?.method
            ? t(`method.${challenge.data.method}.name`)
            : t("btl.deviceTitle")}
        </b>
        <span
          className={styles.live}
          data-live={challenge.isSuccess || undefined}
          title={t("parity.polling")}
        />
      </header>
      {(session.isPending || (currentTurn && challenge.isPending)) && (
        <div className={styles.request} role="status">
          <Spin size="small" /> {t("mobileDevice.sending")}
        </div>
      )}
      {session.data && !mine && (
        <Alert type="warning" title={t("mobileDevice.wrongSigner")} />
      )}
      {session.data && mine && !currentTurn && !signed && (
        <Alert type="info" title={t("mobileDevice.inactive")} />
      )}
      {wrongRequest && (
        <Alert type="warning" title={t("mobileDevice.replaced")} />
      )}
      {!signed ? (
        <SigningError
          error={session.error ?? challenge.error ?? approve.error}
        />
      ) : null}
      {signed ? (
        <div className={styles.done} role="status" data-testid="device-result">
          <CheckCircleFilled className={styles.doneOk} />
          <b>{t("btl.signedConfirmed")}</b>
          {next && (
            <p>
              {t("mobileDevice.nextSigner", {
                name: signerDisplayName(
                  next,
                  user,
                  t("btl.signerNameUnavailable"),
                ),
              })}
            </p>
          )}
        </div>
      ) : approved ? (
        <Alert type="info" title={t("btl.approvedWaiting")} />
      ) : null}
      {!signed && mine && !wrongRequest ? (
        <>
          <div className={`${styles.request} ${styles.challengeRequest}`}>
            <div className={styles.requestHeading}>
              <p className={styles.from}>
                {t("device.request.from", {
                  party:
                    session.data?.contractSnapshot?.parties?.buyer?.name ??
                    session.data?.organizationId ??
                    t("btl.noData"),
                })}
              </p>
              <h3 className={styles.docTitle}>
                {session.data
                  ? demoContractTitle(
                      session.data.contractSnapshot?.contract?.title ??
                        session.data.contractId,
                      session.data.contractId,
                    )
                  : null}
              </h3>
              {appApproval && pending && (
                <p className={styles.requestHint}>
                  {t("btl.reviewAppRequest")}
                </p>
              )}
            </div>
            {challenge.data?.expiresAt && (
              <div className={styles.timing}>
                <ClockCircleOutlined className={styles.clock} aria-hidden />
                <dl className={styles.timingFacts}>
                  <div>
                    <dt>{t("remote.left")}</dt>
                    <dd className={expired ? styles.soon : styles.countdown}>
                      {formatCountdown(
                        Date.parse(challenge.data.expiresAt) - now,
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>{t("btl.expiresAt")}</dt>
                    <dd>{formatDateTime(challenge.data.expiresAt)}</dd>
                  </div>
                </dl>
              </div>
            )}
            {pending && mode === "MESSAGE_OTP" ? (
              <details className={styles.code}>
                <summary>{t("btl.demoInbox")}</summary>
                <div className={styles.message}>
                  <b data-testid="device-code">
                    {challenge.data?.code ?? t("btl.noData")}
                  </b>
                  <small>{t("btl.demoInboxHint")}</small>
                </div>
              </details>
            ) : pending && !mode && challenge.data?.code ? (
              <div className={styles.code}>
                <span>{t("remote.code")}</span>
                <b data-testid="device-code">{challenge.data.code}</b>
                <small>{t("btl.codeExplanation")}</small>
              </div>
            ) : null}
            {session.data?.documentSha256 && (
              <details className={styles.fingerprint}>
                <summary>{t("device.request.fingerprint")}</summary>
                <p>{t("device.request.fingerprintHint")}</p>
                <TrackingCode code={session.data.documentSha256} />
              </details>
            )}
            {!appApproval && !approved ? (
              <div className={styles.pin}>
                {needsToken ? (
                  <div className={styles.token}>
                    <UsbOutlined className={styles.tokenIcon} />
                    <p>{t("btl.insertVirtualToken")}</p>
                    <Button
                      disabled={!pending}
                      onClick={() => setInsertedToken(transaction)}
                      data-testid="device-insert-token"
                    >
                      {t("device.token.insertAction")}
                    </Button>
                  </div>
                ) : null}
                {mode === "TOKEN_PIN" && pending && !needsToken ? (
                  <small>{t("btl.demoTokenPin")}</small>
                ) : null}
                <span
                  id="signing-device-code-label"
                  className={styles.pinLabel}
                >
                  {t(
                    mode === "TOKEN_PIN"
                      ? "btl.enterTokenPin"
                      : "btl.enterCode",
                  )}
                </span>
                <Input.OTP
                  key={transaction}
                  id="signing-device-code"
                  aria-labelledby="signing-device-code-label"
                  length={DEVICE_CODE_LENGTH}
                  size="large"
                  type={mode === "TOKEN_PIN" ? "password" : "text"}
                  inputMode="numeric"
                  autoComplete={mode === "TOKEN_PIN" ? "off" : "one-time-code"}
                  formatter={(value) => value.replace(/[^\d ]/g, "")}
                  onInput={(digits) =>
                    setInput({
                      transaction,
                      code: digits.join("").replace(/\D/g, ""),
                    })
                  }
                  disabled={!pending || needsToken || approve.isPending}
                />
              </div>
            ) : null}
            {expired ? (
              <Alert type="warning" title={t("btl.challengeExpired")} />
            ) : null}
            {challenge.data?.status === "REJECTED" ? (
              <Alert type="warning" title={t("remote.ended.REJECTED")} />
            ) : null}
            <div className={`${styles.actions} ${styles.challengeActions}`}>
              <Button
                danger
                disabled={!pending || approve.isPending}
                data-testid="device-reject"
                onClick={() => approve.mutate("REJECT")}
              >
                {t("remote.cancel")}
              </Button>
              <Button
                type="primary"
                data-testid="device-confirm-code"
                disabled={
                  !pending ||
                  needsToken ||
                  (!appApproval && !isDeviceCode(code))
                }
                loading={approve.isPending}
                onClick={() => approve.mutate("APPROVE")}
              >
                {t(appApproval ? "btl.approveAppRequest" : "btl.confirmDevice")}
              </Button>
              <Button
                type="text"
                icon={<ReloadOutlined />}
                className={styles.refresh}
                onClick={() => {
                  void challenge.refetch();
                  void session.refetch();
                }}
              >
                {t("btl.refresh")}
              </Button>
            </div>
          </div>
        </>
      ) : null}
      <footer className={styles.footer}>{t("device.simulated")}</footer>
    </section>
  );
}

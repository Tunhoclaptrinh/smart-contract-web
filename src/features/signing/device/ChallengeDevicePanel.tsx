import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Input } from "antd";
import {
  CheckCircleFilled,
  MobileOutlined,
  SafetyCertificateOutlined,
  UsbOutlined,
} from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import {
  approveSigningDevice,
  getDeviceChallenge,
  getSigningSession,
} from "../api";
import { SigningError } from "../components/SigningError";
import { isDeviceCode } from "../lib/ui";
import { useCurrentUser } from "@/shared/auth/session";
import styles from "./DevicePanel.module.css";
import { formatCountdown } from "../lib/helpers";
import { demoContractTitle } from "@/features/contracts/lib/demo-contract-title";

export function ChallengeDevicePanel({
  sessionId,
  stepNo,
  variant = "page",
}: {
  sessionId: string;
  stepNo: number;
  variant?: "page" | "dock";
}) {
  const { t } = useTranslation("signing");
  const user = useCurrentUser();
  const client = useQueryClient();
  const [code, setCode] = useState("");
  const [insertedToken, setInsertedToken] = useState<string>();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const session = useQuery({
    queryKey: ["signing", "device-session", user.id, sessionId],
    queryFn: () => getSigningSession(sessionId),
    refetchInterval: 3000,
  });
  const challenge = useQuery({
    queryKey: ["signing", "challenge", user.id, sessionId, stepNo],
    queryFn: () => getDeviceChallenge(sessionId, stepNo),
    retry: false,
    refetchInterval: (query) => (query.state.error ? false : 3000),
  });
  const approve = useMutation({
    mutationFn: (decision: "APPROVE" | "REJECT") =>
      approveSigningDevice(sessionId, stepNo, {
        decision,
        transactionId: challenge.data?.transactionId,
        code: decision === "APPROVE" && code ? code : undefined,
      }),
    onSuccess: () => setCode(""),
    onSettled: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ["signing"] }),
        client.invalidateQueries({
          queryKey: ["signing-device", "inbox", user.id],
        }),
      ]);
    },
  });
  const step = session.data?.steps.find(
    (candidate) => candidate.stepNo === stepNo,
  );
  const signed = step?.status === "SIGNED";
  const mine = step?.signerUserId === user.id;
  const expired =
    challenge.data?.status === "EXPIRED" ||
    (challenge.data?.status === "PENDING" &&
      !!challenge.data.expiresAt &&
      Date.parse(challenge.data.expiresAt) <= now);
  const pending =
    challenge.data?.status === "PENDING" && !expired && !signed && mine;
  const mode = challenge.data?.confirmationMode;
  const appApproval = mode === "APP_APPROVAL";
  const approved = challenge.data?.status === "APPROVED";
  const usb = challenge.data?.method === "USB_TOKEN";
  const transaction = challenge.data?.transactionId ?? `${sessionId}:${stepNo}`;
  const needsToken = usb && insertedToken !== transaction;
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
      {!signed ? (
        <SigningError
          error={session.error ?? challenge.error ?? approve.error}
        />
      ) : null}
      {signed ? (
        <div className={styles.done} data-testid="device-result">
          <CheckCircleFilled className={styles.doneOk} />
          <b>{t("btl.signedConfirmed")}</b>
        </div>
      ) : approved ? (
        <Alert type="info" title={t("btl.approvedWaiting")} />
      ) : null}
      {!signed ? (
        <>
          <div className={styles.request}>
            <p className={styles.from}>
              {t("device.request.from", {
                party: session.data?.organizationId ?? t("btl.noData"),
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
            ) : appApproval && pending ? (
              <p>{t("btl.reviewAppRequest")}</p>
            ) : null}
            <dl className={styles.facts}>
              <div>
                <dt>{t("device.request.hash")}</dt>
                <dd style={{ overflowWrap: "anywhere" }}>
                  {session.data?.documentSha256 ?? t("btl.noData")}
                </dd>
              </div>
              <div>
                <dt>{t("remote.left")}</dt>
                <dd className={expired ? styles.soon : undefined}>
                  {challenge.data?.expiresAt
                    ? formatCountdown(
                        Date.parse(challenge.data.expiresAt) - now,
                      )
                    : t("btl.noData")}
                </dd>
              </div>
              <div>
                <dt>{t("btl.expiresAt")}</dt>
                <dd>{challenge.data?.expiresAt ?? t("btl.noData")}</dd>
              </div>
            </dl>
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
                <label htmlFor="signing-device-code">
                  {t(
                    mode === "TOKEN_PIN"
                      ? "btl.enterTokenPin"
                      : "btl.enterCode",
                  )}
                </label>
                <Input
                  id="signing-device-code"
                  type={mode === "TOKEN_PIN" ? "password" : "text"}
                  inputMode="numeric"
                  autoComplete={mode === "TOKEN_PIN" ? "off" : "one-time-code"}
                  maxLength={4}
                  value={code}
                  onChange={(event) =>
                    setCode(event.target.value.replace(/\D/g, ""))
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
            <div className={styles.actions}>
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
                onClick={() => {
                  void challenge.refetch();
                  void session.refetch();
                }}
              >
                {t("btl.refresh")}
              </Button>
            </div>
          </div>
          <div className={styles.cert}>
            <SafetyCertificateOutlined />
            <div>
              <b>{t("parity.certificateTitle")}</b>
              <span>{t("btl.noData")}</span>
              <span>{t("btl.credentialUnavailable")}</span>
            </div>
          </div>
        </>
      ) : null}
      <footer className={styles.footer}>{t("device.simulated")}</footer>
    </section>
  );
}

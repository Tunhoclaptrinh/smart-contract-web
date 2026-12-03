import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Input, Tooltip } from "antd";
import {
  CheckCircleFilled,
  MobileOutlined,
  SafetyCertificateOutlined,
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
    mutationFn: () => approveSigningDevice(sessionId, stepNo, code),
    onSuccess: async () => {
      setCode("");
      await client.invalidateQueries({ queryKey: ["signing"] });
    },
  });
  const step = session.data?.steps.find(
    (candidate) => candidate.stepNo === stepNo,
  );
  const signed = step?.status === "SIGNED";
  const mine = step?.signerUserId === user.id;
  const expired =
    !!challenge.data?.expiresAt && Date.parse(challenge.data.expiresAt) <= now;
  const pending =
    challenge.data?.status === "PENDING" && !expired && !signed && mine;
  return (
    <section
      className={styles.device}
      data-variant={variant}
      data-testid="device-panel"
    >
      <header className={styles.bar}>
        <MobileOutlined />
        <b>{t("btl.deviceTitle")}</b>
        <span
          className={styles.live}
          data-live={challenge.isSuccess || undefined}
          title={t("parity.polling")}
        />
      </header>
      <SigningError error={session.error ?? challenge.error ?? approve.error} />
      {signed ? (
        <div className={styles.done} data-testid="device-result">
          <CheckCircleFilled className={styles.doneOk} />
          <b>{t("btl.signedConfirmed")}</b>
        </div>
      ) : approve.isSuccess ? (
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
            <div className={styles.code}>
              <span>{t("device.request.code")}</span>
              <b data-testid="device-code">
                {challenge.data?.code ?? t("btl.noData")}
              </b>
              <small>{t("btl.codeExplanation")}</small>
            </div>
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
            <div className={styles.pin}>
              <div className={styles.token}>
                <Tooltip title={t("parity.usbUnavailable")}>
                  <span>
                    <Button disabled block>
                      {t("device.token.insertAction")}
                    </Button>
                  </span>
                </Tooltip>
              </div>
              <label htmlFor="signing-device-code">{t("btl.enterCode")}</label>
              <Input
                id="signing-device-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={4}
                value={code}
                onChange={(event) =>
                  setCode(event.target.value.replace(/\D/g, ""))
                }
                disabled={!pending || approve.isPending || approve.isSuccess}
              />
            </div>
            {expired ? (
              <Alert type="warning" title={t("btl.challengeExpired")} />
            ) : null}
            <div className={styles.actions}>
              <Tooltip title={t("parity.requestActionUnavailable")}>
                <span>
                  <Button danger disabled data-testid="device-reject">
                    {t("device.actions.reject")}
                  </Button>
                </span>
              </Tooltip>
              <Button
                type="primary"
                disabled={!pending || !isDeviceCode(code) || approve.isSuccess}
                loading={approve.isPending}
                onClick={() => approve.mutate()}
              >
                {t("btl.confirmDevice")}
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

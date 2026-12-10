import { useEffect, useState } from "react";
import { Spin, Tooltip } from "antd";
import { MobileOutlined, UsbOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import type { SigningRequest } from "../types";
import shared from "./shared.module.css";
import { formatCountdown } from "../lib/helpers";
import styles from "./RemoteWaiting.module.css";

/**
 * Show what is being signed and wait for Signing to report the result.
 */
export function RemoteWaiting({
  request,
  devicePath,
  deviceTab,
  nextSigner,
}: {
  request: SigningRequest;
  devicePath?: string;
  deviceTab?: Window | null;
  nextSigner?: string;
}) {
  const { t } = useTranslation("signing");
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const expires = Date.parse(request.expiresAt);
  const token = request.channel === "USB_TOKEN";
  const approved =
    request.deviceStatus === "APPROVED" || request.deviceStatus === "SIGNED";

  return (
    <section
      className={`${shared.card} ${styles.waiting}`}
      data-testid="remote-waiting"
    >
      <div className={styles.head}>
        <span className={styles.icon} aria-hidden>
          {token ? <UsbOutlined /> : <MobileOutlined />}
        </span>
        <div>
          <h2>
            {t(token ? "remote.waiting.token" : "remote.waiting.app", {
              method: t(`method.${request.method}.name`),
            })}
          </h2>
          <p role="status">
            {t(
              approved
                ? "btl.approvedWaiting"
                : devicePath
                  ? "mobileDevice.waiting"
                  : "mobileDevice.sending",
            )}
          </p>
        </div>
        <Spin size="small" />
      </div>
      <dl className={styles.facts}>
        <div>
          <dt>{t("remote.hash")}</dt>
          <dd>
            {request.hash ? (
              <Tooltip title={request.hash} trigger={["hover", "focus"]}>
                <code
                  tabIndex={0}
                >{`${request.hash.slice(0, 8)}…${request.hash.slice(-8)}`}</code>
              </Tooltip>
            ) : (
              "—"
            )}
          </dd>
        </div>
        <div>
          <dt>{t("remote.left")}</dt>
          <dd>
            {Number.isFinite(expires)
              ? formatCountdown(Math.max(0, expires - now))
              : "—"}
          </dd>
        </div>
        <div>
          <dt>{t("mobileDevice.afterThisStep")}</dt>
          <dd>{nextSigner ?? t("mobileDevice.finishAfterStep")}</dd>
        </div>
      </dl>
      {devicePath && !approved && (
        <div className={styles.actions}>
          <p className={styles.instructions}>
            {t(
              token
                ? "remote.steps.token"
                : request.method === "VIETTEL_MYSIGN"
                  ? "remote.steps.otp"
                  : "remote.steps.approve",
            )}
          </p>
          {(!deviceTab || deviceTab.closed) && (
            <Tooltip
              title={t("mobileDevice.openHint")}
              trigger={["hover", "focus"]}
            >
              <Link
                to={devicePath}
                target="_blank"
                rel="noopener noreferrer"
                className={shared.btnPrimary}
                data-testid="remote-open-device"
              >
                <MobileOutlined aria-hidden="true" /> {t("mobileDevice.open")}
              </Link>
            </Tooltip>
          )}
        </div>
      )}
    </section>
  );
}

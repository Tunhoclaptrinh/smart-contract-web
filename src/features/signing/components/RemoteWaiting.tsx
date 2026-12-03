import { useEffect, useState } from "react";
import { Button, Spin, Tooltip } from "antd";
import { MobileOutlined, UsbOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import type { SignMethod } from "../transport";
import { formatCountdown, spaceCode } from "../lib/helpers";
import shared from "./shared.module.css";
import styles from "./RemoteWaiting.module.css";

/** The CodeCash waiting layout, with only provider data actually exposed by the service. */
export function RemoteWaiting({
  method,
  hash,
  code,
  expiresAt,
  devicePath,
  error,
}: {
  method: SignMethod;
  hash: string;
  code?: string;
  expiresAt?: string;
  devicePath?: string;
  error?: React.ReactNode;
}) {
  const { t } = useTranslation("signing");
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const token = method === "USB_TOKEN";
  const expiry = expiresAt ? Date.parse(expiresAt) : NaN;
  return (
    <section
      className={`${shared.card} ${styles.waiting}`}
      aria-live="polite"
      data-testid="remote-waiting"
    >
      <div className={styles.head}>
        <span className={styles.icon} aria-hidden>
          {token ? <UsbOutlined /> : <MobileOutlined />}
        </span>
        <div>
          <h2>
            {t(token ? "remote.waiting.token" : "remote.waiting.app", {
              method: t(`method.${method}.name`),
            })}
          </h2>
          <p>{t("remote.waiting.lead")}</p>
        </div>
        <Spin size="small" />
      </div>
      <div className={styles.code}>
        <span>{t("remote.code")}</span>
        <b data-testid="remote-code">
          {code ? spaceCode(code) : t("btl.noData")}
        </b>
        <small>{t("remote.codeHint")}</small>
      </div>
      <dl className={styles.facts}>
        <div>
          <dt>{t("remote.hash")}</dt>
          <dd>
            <code>
              {hash.slice(0, 8)}…{hash.slice(-8)}
            </code>
          </dd>
        </div>
        <div>
          <dt>{t("remote.left")}</dt>
          <dd>
            {Number.isFinite(expiry)
              ? formatCountdown(expiry - now)
              : t("btl.noData")}
          </dd>
        </div>
        <div>
          <dt>{t("remote.transaction")}</dt>
          <dd>{t("btl.noData")}</dd>
        </div>
      </dl>
      <ol className={styles.steps}>
        <li>
          {t(devicePath ? "parity.waitOpenDevice" : "btl.pendingProvider")}
          {devicePath ? (
            <>
              {" "}
              <Link to={devicePath}>{t("btl.openDevice")}</Link>
            </>
          ) : null}
        </li>
        <li>{t("remote.steps.match")}</li>
        <li>{t("parity.waitEnterCode")}</li>
      </ol>
      {error}
      <div className={styles.actions}>
        <Tooltip title={t("parity.requestActionUnavailable")}>
          <span>
            <Button disabled data-testid="remote-cancel">
              {t("remote.cancel")}
            </Button>
          </span>
        </Tooltip>
        <Tooltip title={t("parity.requestActionUnavailable")}>
          <span>
            <Button disabled data-testid="remote-resend">
              {t("remote.resend")}
            </Button>
          </span>
        </Tooltip>
      </div>
    </section>
  );
}

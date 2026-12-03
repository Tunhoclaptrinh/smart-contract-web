import { MobileOutlined, SafetyCertificateOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import type { SigningSessionSummary } from "../transport";
import styles from "./DevicePanel.module.css";
import { demoContractTitle } from "@/features/contracts/lib/demo-contract-title";

/** CodeCash idle, certificate and recent-history areas; empty certificate data stays explicit. */
export function IdleDevicePanel({
  sessions = [],
  loading = false,
  variant = "page",
}: {
  sessions?: SigningSessionSummary[];
  loading?: boolean;
  variant?: "page" | "dock";
}) {
  const { t } = useTranslation("signing");
  return (
    <div
      className={styles.device}
      data-variant={variant}
      data-testid="signing-device"
    >
      <header className={styles.bar}>
        <MobileOutlined />
        <b>{t("btl.deviceTitle")}</b>
        <span className={styles.live} title={t("parity.polling")} />
      </header>
      <div className={styles.idle} data-testid="device-idle">
        <p className={styles.idleText}>
          {t(loading ? "btl.loading" : "device.idle")}
        </p>
        <div className={styles.cert}>
          <SafetyCertificateOutlined />
          <div>
            <b>{t("parity.certificateTitle")}</b>
            <span>{t("btl.noData")}</span>
            <span>{t("btl.credentialUnavailable")}</span>
          </div>
        </div>
        <b>{t("parity.recentSessions")}</b>
        {sessions.length ? (
          <ul className={styles.recent}>
            {sessions.slice(0, 3).map((session) => (
              <li key={session.id}>
                <span>
                  {demoContractTitle(session.title, session.contractId)}
                </span>
                <em>
                  {t(`btl.sessionStatus.${session.status}`, {
                    defaultValue: t("btl.unknownStatus"),
                  })}
                </em>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.idleText}>{t("btl.noData")}</p>
        )}
      </div>
      <footer className={styles.footer}>{t("device.simulated")}</footer>
    </div>
  );
}

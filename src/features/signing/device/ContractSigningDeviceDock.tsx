import { useState } from "react";
import { Badge, Button, QRCode, Tooltip } from "antd";
import {
  CloseOutlined,
  MobileOutlined,
  QrcodeOutlined,
} from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { ChallengeDevicePanel as DevicePanel } from "./ChallengeDevicePanel";
import { IdleDevicePanel } from "./IdleDevicePanel";
import styles from "./SigningDeviceDock.module.css";

/** CodeCash corner device entry, scoped to the active request exposed by this backend. */
export function ContractSigningDeviceDock({
  sessionId,
  stepNo,
  pending = false,
  open,
  onOpenChange,
}: {
  sessionId: string;
  stepNo: number;
  pending?: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation("signing");
  const [qr, setQr] = useState(false);
  const phoneUrl = `${window.location.origin}/device${pending ? `?session=${encodeURIComponent(sessionId)}&step=${stepNo}` : ""}`;
  return (
    <div className={styles.dock} data-testid="signing-dock">
      {open ? (
        <div
          className={styles.panel}
          style={{ maxHeight: "calc(100dvh - 140px)" }}
          role="dialog"
          aria-label={t("device.dock.title")}
          data-testid="signing-dock-panel"
        >
          <div className={styles.panelHead}>
            <b>{t("device.dock.title")}</b>
            <Tooltip title={t("device.dock.phone")}>
              <Button
                type="text"
                size="small"
                icon={<QrcodeOutlined />}
                aria-label={t("device.dock.phone")}
                aria-pressed={qr}
                onClick={() => setQr((value) => !value)}
                data-testid="signing-dock-qr"
              />
            </Tooltip>
            <Button
              type="text"
              size="small"
              icon={<CloseOutlined />}
              aria-label={t("device.dock.close")}
              onClick={() => {
                setQr(false);
                onOpenChange(false);
              }}
            />
          </div>
          {qr ? (
            <div className={styles.qr}>
              <QRCode value={phoneUrl} size={148} bordered={false} />
              <p>{t("parity.qrHint")}</p>
            </div>
          ) : pending ? (
            <DevicePanel sessionId={sessionId} stepNo={stepNo} variant="dock" />
          ) : (
            <IdleDevicePanel variant="dock" />
          )}
        </div>
      ) : null}
      <Tooltip title={t("device.dock.title")}>
        <Badge dot={pending}>
          <Button
            className={styles.trigger}
            data-pending={pending || undefined}
            shape="circle"
            size="large"
            icon={<MobileOutlined />}
            aria-label={t("device.dock.title")}
            aria-expanded={open}
            onClick={() => {
              setQr(false);
              onOpenChange(!open);
            }}
            data-testid="signing-dock-toggle"
          />
        </Badge>
      </Tooltip>
    </div>
  );
}

import { useState } from "react";
import { Badge, Button, Tooltip } from "antd";
import {
  CloseOutlined,
  ExportOutlined,
  MobileOutlined,
} from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router-dom";
import { DevicePanel } from "./DevicePanel";
import { useSigningDevice } from "./useSigningDevice";
import styles from "./SigningDeviceDock.module.css";

/**
 * The corner entry to the simulated signing device. Stays hidden when no remote device session
 * is active on the gateway.
 */
export function SigningDeviceDock({ userId }: { userId: string }) {
  const { t } = useTranslation("signing");
  const { pathname } = useLocation();
  const device = useSigningDevice(userId);
  const [open, setOpen] = useState(false);
  const count = device.pending.length;

  if (!device.enabled || pathname === "/device") return null;

  return (
    <div className={styles.dock} data-testid="signing-dock">
      {open ? (
        <div
          className={styles.panel}
          role="dialog"
          aria-label={t("device.dock.title")}
          data-testid="signing-dock-panel"
        >
          <div className={styles.panelHead}>
            <b>{t("device.dock.title")}</b>
            <Tooltip title={t("mobileDevice.openHint")}>
              <Button
                type="text"
                size="small"
                icon={<ExportOutlined />}
                aria-label={t("mobileDevice.open")}
                href="/device"
                target="_blank"
                rel="noopener noreferrer"
              />
            </Tooltip>
            <Button
              type="text"
              size="small"
              icon={<CloseOutlined />}
              aria-label={t("device.dock.close")}
              onClick={() => setOpen(false)}
            />
          </div>
          <DevicePanel device={device} variant="dock" />
        </div>
      ) : null}
      <Tooltip
        title={
          count ? t("device.dock.pending", { count }) : t("device.dock.idle")
        }
        placement="left"
      >
        <Badge count={count} size="small" offset={[-4, 4]}>
          <button
            type="button"
            className={styles.trigger}
            data-pending={count > 0 || undefined}
            aria-label={t("device.dock.open")}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            data-testid="signing-dock-trigger"
          >
            <MobileOutlined />
          </button>
        </Badge>
      </Tooltip>
    </div>
  );
}

import { Alert, Segmented, Space } from "antd";
import { useTranslation } from "react-i18next";

export type SettlementChannel = "SIMULATOR" | "QR";

/** Per-payment choice between the bank simulator and the real payOS QR. Defaults to the simulator. */
export function SettlementChannelSwitch({
  value,
  onChange,
}: {
  value: SettlementChannel;
  onChange: (value: SettlementChannel) => void;
}) {
  const { t } = useTranslation("milestones");
  return (
    <Space orientation="vertical" style={{ width: "100%" }}>
      <Segmented<SettlementChannel>
        data-testid="settlement-channel"
        value={value}
        onChange={onChange}
        options={[
          { value: "SIMULATOR", label: t("payment.channel.simulator") },
          { value: "QR", label: t("payment.channel.qr") },
        ]}
      />
      <Alert
        type={value === "QR" ? "warning" : "info"}
        showIcon
        title={t(
          value === "QR"
            ? "payment.channel.qrHint"
            : "payment.channel.simulatorHint",
        )}
      />
    </Space>
  );
}

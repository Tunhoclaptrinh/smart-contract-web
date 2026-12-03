import "../registerLocales";
import { Button, Form, Input, InputNumber } from "antd";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router-dom";
import { withPermission } from "@/shared/auth/Can";
import { useCurrentUser } from "@/shared/auth/session";
import { ChallengeDevicePanel as DevicePanel } from "../device/ChallengeDevicePanel";
import { IdleDevicePanel } from "../device/IdleDevicePanel";
import { useContractSigningDevice } from "../device/useContractSigningDevice";
import { SigningError } from "../components/SigningError";
import styles from "./ContractDevicePage.module.css";
import "../signingTokens.css";

export function ContractDevicePage() {
  const { t } = useTranslation("signing");
  const [params, setParams] = useSearchParams();
  const sessionId = params.get("session") ?? "";
  const stepNo = Number(params.get("step"));
  const user = useCurrentUser();
  const inbox = useContractSigningDevice(user.id, !sessionId);
  const active =
    sessionId && Number.isInteger(stepNo) && stepNo > 0
      ? { sessionId, stepNo }
      : inbox.data?.pending[0];
  return (
    <main className={styles.page}>
      <div className={styles.frame}>
        <SigningError error={inbox.error} />
        {active ? (
          <DevicePanel
            key={`${active.sessionId}:${active.stepNo}`}
            sessionId={active.sessionId}
            stepNo={active.stepNo}
          />
        ) : (
          <IdleDevicePanel
            sessions={inbox.data?.sessions}
            loading={inbox.isFetching}
          />
        )}
        <section style={{ padding: 16 }}>
          <h2>{t("parity.selectRequest")}</h2>
          <Form
            layout="vertical"
            onFinish={(value: { session: string; step: number }) =>
              setParams({
                session: value.session.trim(),
                step: String(value.step),
              })
            }
            initialValues={{
              session: sessionId,
              step: Number.isInteger(stepNo) && stepNo > 0 ? stepNo : 1,
            }}
          >
            <Form.Item
              name="session"
              label={t("btl.sessionId")}
              rules={[
                {
                  required: true,
                  whitespace: true,
                  message: t("btl.required"),
                },
              ]}
            >
              <Input />
            </Form.Item>
            <Form.Item
              name="step"
              label={t("btl.stepNo")}
              rules={[{ required: true, message: t("btl.required") }]}
            >
              <InputNumber min={1} precision={0} />
            </Form.Item>
            <Button htmlType="submit">{t("btl.openDevice")}</Button>
          </Form>
          <Link to="/signing">
            <Button style={{ marginTop: 16 }}>{t("btl.backToSessions")}</Button>
          </Link>
        </section>
      </div>
    </main>
  );
}
export default withPermission(ContractDevicePage, "signing:sign");

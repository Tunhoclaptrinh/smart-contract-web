import "../registerLocales";
import { Alert, Button, Form, Input, InputNumber } from "antd";
import { useTranslation } from "react-i18next";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { withPermission } from "@/shared/auth/Can";
import { useCurrentUser, useSession } from "@/shared/auth/session";
import { ChallengeDevicePanel as DevicePanel } from "../device/ChallengeDevicePanel";
import { IdleDevicePanel } from "../device/IdleDevicePanel";
import { useContractSigningDevice } from "../device/useContractSigningDevice";
import { SigningError } from "../components/SigningError";
import styles from "./ContractDevicePage.module.css";
import "../signingTokens.css";

export function ContractDevicePage() {
  const { t } = useTranslation("signing");
  const route = useParams();
  const [params, setParams] = useSearchParams();
  const sessionId = route.sessionId ?? params.get("session") ?? "";
  const stepNo = Number(route.stepNo ?? params.get("step"));
  const user = useCurrentUser();
  const { signOut } = useSession();
  const inbox = useContractSigningDevice(user.id, !sessionId);
  const active =
    sessionId && Number.isInteger(stepNo) && stepNo > 0
      ? { sessionId, stepNo }
      : inbox.data?.pending[0];
  return (
    <main className={styles.page}>
      <div className={styles.frame} data-testid="device-simulator">
        <header className={styles.header}>
          <h1>{t("mobileDevice.title")}</h1>
          {route.sessionId && <p>{t("mobileDevice.tabInstructions")}</p>}
        </header>
        <SigningError error={inbox.error} />
        {active ? (
          <DevicePanel
            key={`${active.sessionId}:${active.stepNo}`}
            sessionId={active.sessionId}
            stepNo={active.stepNo}
            expectedTransactionId={route.transactionId}
          />
        ) : route.sessionId ? (
          <Alert type="warning" showIcon title={t("mobileDevice.invalid")} />
        ) : (
          <IdleDevicePanel
            sessions={inbox.data?.sessions}
            loading={inbox.isFetching}
          />
        )}
        {!route.sessionId && (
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
              <Button style={{ marginTop: 16 }}>
                {t("btl.backToSessions")}
              </Button>
            </Link>
          </section>
        )}
        {route.sessionId && (
          <div className={styles.account}>
            <span>{user.displayName}</span>
            <Button type="link" size="small" onClick={signOut}>
              {t("common:topbar.signOut")}
            </Button>
          </div>
        )}
      </div>
    </main>
  );
}
export default withPermission(ContractDevicePage, "signing:sign");

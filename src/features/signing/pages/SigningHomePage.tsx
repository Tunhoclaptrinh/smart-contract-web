import "../registerLocales";
import { useQuery } from "@tanstack/react-query";
import { Alert, Button, Space, Table } from "antd";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { AppPage } from "@/shared/layout/AppPage";
import { Can, withPermission } from "@/shared/auth/Can";
import { useCurrentUser } from "@/shared/auth/session";
import { platform } from "@/shared/api/platform";
import { SigningError } from "../components/SigningError";
import { demoContractTitle } from "@/features/contracts/lib/demo-contract-title";

interface SessionSummary {
  id: string;
  contractId: string;
  title: string;
  status: string;
  nextSignerName: string | null;
}
export function SigningHomePage() {
  const { t } = useTranslation("signing");
  const user = useCurrentUser();
  const sessions = useQuery({
    queryKey: ["signing", "sessions", user.id],
    queryFn: () => platform.get<SessionSummary[]>("/signing-sessions"),
    refetchInterval: 5000,
    retry: false,
  });
  return (
    <AppPage active="signing" breadcrumb={[{ label: t("btl.signingTitle") }]}>
      <Alert
        type="info"
        title={t("btl.sessionsGuide")}
        style={{ marginBottom: 16 }}
      />
      <Can permission="signing:sign">
        <Link to="/signing/new">
          <Button type="primary">{t("btl.createSession")}</Button>
        </Link>
      </Can>
      <Space wrap style={{ marginBlock: 16 }}>
        <Link to="/contracts">{t("flow.breadcrumb.parent")}</Link>
        <Link to="/device">{t("btl.deviceTitle")}</Link>
        <Link to="/public/verify">{t("nav.publicVerify")}</Link>
      </Space>
      <SigningError error={sessions.error} />
      <Table
        rowKey="id"
        loading={sessions.isPending}
        dataSource={sessions.data}
        scroll={{ x: 700 }}
        columns={[
          { title: t("btl.contractId"), dataIndex: "contractId" },
          {
            title: t("btl.contractTitle"),
            dataIndex: "title",
            render: (title: string, session) =>
              demoContractTitle(title, session.contractId),
          },
          {
            title: t("btl.state"),
            dataIndex: "status",
            render: (status: string) =>
              t(`btl.sessionStatus.${status}`, {
                defaultValue: t("btl.unknownStatus"),
              }),
          },
          { title: t("btl.nextSigner"), dataIndex: "nextSignerName" },
          {
            title: t("btl.actions"),
            render: (_, row) => (
              <Space>
                <Link
                  to={`/contracts/${encodeURIComponent(row.contractId)}/signing`}
                >
                  {t("btl.openSequence")}
                </Link>
                <Link to={`/verify/${encodeURIComponent(row.contractId)}`}>
                  {t("btl.runVerification")}
                </Link>
              </Space>
            ),
          },
        ]}
      />
    </AppPage>
  );
}
export default withPermission(SigningHomePage, "signing:verify");

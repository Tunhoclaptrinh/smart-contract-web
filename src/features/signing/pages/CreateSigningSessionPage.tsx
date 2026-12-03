import "../registerLocales";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Alert, Button, Form, Input, Space, Table } from "antd";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { listContracts } from "@/features/contracts/api";
import { AppPage } from "@/shared/layout/AppPage";
import { withPermission } from "@/shared/auth/Can";
import { useCurrentUser } from "@/shared/auth/session";
import { Money } from "@/shared/ui/Money";
import { SigningError } from "../components/SigningError";
import { demoContractTitle } from "@/features/contracts/lib/demo-contract-title";

export function CreateSigningSessionPage() {
  const { t } = useTranslation("signing");
  const user = useCurrentUser();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [page, setPage] = useState(1);
  const contracts = useQuery({
    queryKey: ["signing", "ready-contracts", user.id, page],
    queryFn: ({ signal }) =>
      listContracts(
        { page, limit: 10, filters: { status: ["AGREED"] } },
        signal,
      ),
    retry: false,
  });
  return (
    <AppPage
      active="signing"
      breadcrumb={[
        { label: t("btl.signingTitle"), to: "/signing" },
        { label: t("btl.createSession") },
      ]}
    >
      <Alert
        type="info"
        showIcon
        title={t("btl.creationGuide")}
        description={t("btl.creationRequirement")}
        style={{ marginBottom: 20 }}
      />
      <Form
        layout="vertical"
        initialValues={{ contractId: params.get("contract") ?? "" }}
        onFinish={(value: { contractId: string }) =>
          void navigate(
            `/contracts/${encodeURIComponent(value.contractId.trim())}/sign-positions`,
          )
        }
      >
        <Form.Item
          name="contractId"
          label={t("btl.contractId")}
          rules={[
            { required: true, whitespace: true, message: t("btl.required") },
          ]}
        >
          <Input placeholder={t("btl.contractPlaceholder")} />
        </Form.Item>
        <Button type="primary" htmlType="submit">
          {t("btl.choosePositions")}
        </Button>
      </Form>
      <h2>{t("btl.readyContracts")}</h2>
      <SigningError error={contracts.error} />
      <Table
        rowKey="id"
        loading={contracts.isPending}
        dataSource={contracts.data?.items}
        scroll={{ x: 650 }}
        locale={{ emptyText: t("btl.noReadyContracts") }}
        pagination={{
          current: page,
          pageSize: 10,
          total: contracts.data?.total ?? 0,
          onChange: setPage,
          showSizeChanger: false,
        }}
        columns={[
          { title: t("btl.contractId"), dataIndex: "code" },
          {
            title: t("btl.contractTitle"),
            dataIndex: "title",
            render: (title: string, contract) =>
              demoContractTitle(title, contract.id),
          },
          {
            title: t("btl.contractValue"),
            dataIndex: "valueVnd",
            render: (value: string) => <Money value={value} context="full" />,
          },
          {
            title: t("btl.actions"),
            render: (_, contract) => (
              <Link
                to={`/contracts/${encodeURIComponent(contract.id)}/sign-positions`}
              >
                <Button>{t("btl.choosePositions")}</Button>
              </Link>
            ),
          },
        ]}
      />
      <Space wrap>
        <Link to="/contracts">{t("btl.reviewContracts")}</Link>
        <Link to="/signing">{t("btl.backToSessions")}</Link>
      </Space>
    </AppPage>
  );
}
export default withPermission(CreateSigningSessionPage, "signing:sign");

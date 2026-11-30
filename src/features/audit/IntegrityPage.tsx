import { Table, Tag, Typography } from "antd";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { auditApi, type Chain } from "./api";
import { forAuditRoles, Result, Screen } from "./audit-ui";

export function chainStatus(chain: Chain) {
  if (!chain.ok) return "broken";
  return chain.sealed === 0 ? "unknown" : "valid";
}

function IntegrityPage() {
  const { t } = useTranslation("audit");
  const report = useQuery({
    queryKey: ["audit", "verify"],
    queryFn: auditApi.verify,
  });
  return (
    <Screen title={t("tv6.integrity")} refresh={() => void report.refetch()}>
      <Result pending={report.isPending} failed={report.isError}>
        <Table<Chain>
          rowKey="source"
          dataSource={report.data?.chains}
          pagination={false}
          locale={{ emptyText: t("tv6.empty") }}
          columns={[
            { title: t("tv6.source"), dataIndex: "source" },
            {
              title: t("tv6.status"),
              render: (_, chain) => (
                <Tag
                  color={
                    chain.ok ? (chain.sealed ? "green" : "default") : "red"
                  }
                >
                  {t("tv6." + chainStatus(chain))}
                </Tag>
              ),
            },
            { title: t("tv6.sealed"), dataIndex: "sealed" },
            {
              title: t("tv6.head"),
              render: (_, chain) =>
                chain.head ? (
                  <Typography.Text code copyable>
                    {chain.head.hash}
                  </Typography.Text>
                ) : (
                  "—"
                ),
            },
            {
              title: t("tv6.anchor"),
              render: (_, chain) =>
                chain.anchor ? t("tv6.anchorStatus." + chain.anchor) : "—",
            },
            {
              title: t("tv6.problem"),
              render: (_, chain) =>
                chain.firstBroken
                  ? chain.firstBroken.seq + " · " + chain.firstBroken.problem
                  : "—",
            },
          ]}
        />
      </Result>
    </Screen>
  );
}
export default forAuditRoles(["AUDITOR"], IntegrityPage);

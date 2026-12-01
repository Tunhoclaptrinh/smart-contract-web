import { useQuery } from "@tanstack/react-query";
import { Descriptions, Table, Tag } from "antd";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router-dom";
import { ApiError } from "@scw/api-client";
import { withPermission } from "@/shared/auth/Can";
import { AppPage } from "@/shared/layout/AppPage";
import { formatDate, formatDecimalString } from "@/shared/lib/format";
import { PageState } from "@/shared/ui/PageState";
import {
  blockingConditions,
  getExecution,
  milestoneActionPath,
  shouldVirtualizeMilestoneTable,
  type Milestone,
} from "../api";

function ContractDetailPage() {
  const { t } = useTranslation("execution");
  const { contractId = "" } = useParams();
  const result = useQuery({
    queryKey: ["executions", "detail", contractId],
    queryFn: ({ signal }) => getExecution(contractId, signal),
  });
  const detail = result.data;
  const virtual = shouldVirtualizeMilestoneTable(
    detail?.milestones.length ?? 0,
  );
  return (
    <AppPage
      active="execution"
      breadcrumb={[
        { label: t("contracts"), to: "/execution/contracts" },
        { label: detail?.contract.title ?? t("contract") },
      ]}
    >
      {result.isPending && <PageState kind="loading" />}
      {result.isError && (
        <PageState
          kind={
            result.error instanceof ApiError && result.error.status === 404
              ? "notFound"
              : "error"
          }
          onRetry={() => void result.refetch()}
        />
      )}
      {detail && (
        <>
          <Descriptions
            items={[
              {
                key: "buyer",
                label: t("buyer"),
                children: detail.contract.buyer.name,
              },
              {
                key: "supplier",
                label: t("supplier"),
                children: detail.contract.supplier.name,
              },
              {
                key: "value",
                label: t("value"),
                children: formatDecimalString(detail.contract.valueVnd),
              },
            ]}
          />
          <Table<Milestone>
            rowKey="id"
            dataSource={detail.milestones}
            pagination={false}
            virtual={virtual}
            scroll={virtual ? { x: 950, y: 520 } : { x: 750 }}
            locale={{ emptyText: t("noMilestones") }}
            columns={[
              {
                key: "milestone",
                title: t("milestone"),
                render: (_, row) => `${row.sequence}. ${row.name}`,
              },
              {
                key: "due",
                title: t("due"),
                render: (_, row) =>
                  row.dueDate ? formatDate(row.dueDate) : "—",
              },
              {
                key: "value",
                title: t("value"),
                render: (_, row) => formatDecimalString(row.plannedVnd),
              },
              {
                key: "status",
                title: t("status.title"),
                render: (_, row) => <Tag>{t(`status.${row.status}`)}</Tag>,
              },
              {
                key: "pending",
                title: t("pending"),
                render: (_, row) =>
                  blockingConditions(row.pending).map((item) => (
                    <Tag key={item.key}>
                      {t(`condition.${item.subject ?? item.kind}`, {
                        defaultValue: item.subject ?? item.kind,
                      })}
                    </Tag>
                  )),
              },
              {
                key: "action",
                title: t("action"),
                render: (_, row) => (
                  <Link to={milestoneActionPath(row.id)}>
                    {t("openWorkspace")}
                  </Link>
                ),
              },
            ]}
          />
        </>
      )}
    </AppPage>
  );
}

export default withPermission(ContractDetailPage, "contracts:read");

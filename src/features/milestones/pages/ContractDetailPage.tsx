import { startTransition, useDeferredValue, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Descriptions, Input, Space, Table, Tag, Typography } from "antd";
import type { ColumnsType } from "antd/es/table";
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
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const result = useQuery({
    queryKey: ["executions", "detail", contractId],
    queryFn: ({ signal }) => getExecution(contractId, signal),
  });
  const detail = result.data;

  const filteredMilestones = useMemo(() => {
    const items = detail?.milestones ?? [];
    const term = deferredSearch.trim().toLowerCase();
    if (!term) return items;
    return items.filter(
      (item) =>
        item.name.toLowerCase().includes(term) ||
        String(item.sequence).includes(term),
    );
  }, [detail?.milestones, deferredSearch]);

  const virtual = shouldVirtualizeMilestoneTable(filteredMilestones.length);

  const columns = useMemo<ColumnsType<Milestone>>(
    () => [
      {
        key: "milestone",
        title: t("milestone"),
        render: (_, row) => `${row.sequence}. ${row.name}`,
      },
      {
        key: "due",
        title: t("due"),
        render: (_, row) => (row.dueDate ? formatDate(row.dueDate) : "—"),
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
          <Link to={milestoneActionPath(row.id)}>{t("openWorkspace")}</Link>
        ),
      },
    ],
    [t],
  );

  return (
    <AppPage
      active="execution"
      breadcrumb={[
        { label: t("contracts"), to: "/execution/contracts" },
        { label: detail?.contract.code ?? (contractId || t("contract")) },
      ]}
    >
      {result.isPending && (
        <div style={{ minHeight: 420 }}>
          <PageState kind="loading" />
        </div>
      )}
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
        <Space orientation="vertical" size={12} style={{ width: "100%" }}>
          <Typography.Title level={4} style={{ margin: 0 }}>
            {detail.contract.title}
          </Typography.Title>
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
          {detail.milestones.length > 0 && (
            <Input.Search
              data-testid="milestone-search"
              aria-label={t("searchMilestones")}
              placeholder={t("searchMilestones")}
              allowClear
              value={search}
              onChange={(event) => {
                const value = event.target.value;
                startTransition(() => setSearch(value));
              }}
              onSearch={(value) => startTransition(() => setSearch(value))}
            />
          )}
          <Table<Milestone>
            rowKey="id"
            dataSource={filteredMilestones}
            pagination={false}
            virtual={virtual}
            scroll={virtual ? { x: 950, y: 520 } : { x: 750 }}
            locale={{ emptyText: t("noMilestones") }}
            columns={columns}
          />
        </Space>
      )}
    </AppPage>
  );
}

export default withPermission(ContractDetailPage, "contracts:read");

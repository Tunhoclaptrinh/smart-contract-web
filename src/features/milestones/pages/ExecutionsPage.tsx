import { useEffect, useMemo, useState } from "react";
import { Input, Table } from "antd";
import type { ColumnsType } from "antd/es/table";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { withPermission } from "@/shared/auth/Can";
import { AppPage } from "@/shared/layout/AppPage";
import { formatDecimalString } from "@/shared/lib/format";
import { PageState } from "@/shared/ui/PageState";
import { executionPath, listExecutions, type Execution } from "../api";
import styles from "./ExecutionsPage.module.css";

function ExecutionsPage() {
  const { t } = useTranslation("execution");
  const [page, setPage] = useState(1);
  const [draftSearch, setDraftSearch] = useState("");
  const [search, setSearch] = useState("");

  useEffect(() => {
    const trimmed = draftSearch.trim();
    if (trimmed === search) return;
    const timer = window.setTimeout(() => {
      setSearch(trimmed);
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [draftSearch, search]);

  const result = useQuery({
    queryKey: ["executions", page, search],
    queryFn: ({ signal }) => listExecutions(page, search, 20, signal),
  });

  const columns = useMemo<ColumnsType<Execution>>(
    () => [
      {
        key: "contract",
        title: t("contract"),
        render: (_, row) => <Link to={executionPath(row.id)}>{row.title}</Link>,
      },
      {
        key: "buyer",
        title: t("buyer"),
        render: (_, row) => row.buyer.name,
      },
      {
        key: "supplier",
        title: t("supplier"),
        render: (_, row) => row.supplier.name,
      },
      {
        key: "value",
        title: t("value"),
        render: (_, row) => formatDecimalString(row.valueVnd),
      },
    ],
    [t],
  );

  const items = result.data?.items ?? [];

  return (
    <AppPage active="execution" breadcrumb={[{ label: t("contracts") }]}>
      <div className={styles.page}>
        <Input.Search
          aria-label={t("search")}
          placeholder={t("search")}
          allowClear
          value={draftSearch}
          onChange={(event) => setDraftSearch(event.target.value)}
          onSearch={(value) => {
            const trimmed = value.trim();
            setDraftSearch(trimmed);
            setSearch(trimmed);
            setPage(1);
          }}
        />
        {result.isError ? (
          <PageState kind="error" onRetry={() => void result.refetch()} />
        ) : (
          <Table<Execution>
            rowKey="id"
            loading={result.isPending}
            dataSource={items}
            locale={{ emptyText: t("noContracts") }}
            pagination={{
              current: result.data?.page ?? page,
              pageSize: result.data?.limit ?? 20,
              total: result.data?.total ?? 0,
              showSizeChanger: false,
              onChange: setPage,
            }}
            columns={columns}
          />
        )}
      </div>
    </AppPage>
  );
}

export default withPermission(ExecutionsPage, "contracts:read");

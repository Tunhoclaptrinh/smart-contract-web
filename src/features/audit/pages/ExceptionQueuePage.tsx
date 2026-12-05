import { useState } from "react";
import { EyeOutlined, SearchOutlined } from "@ant-design/icons";
import { ApiError } from "@scw/api-client";
import { type DataTableColumn } from "@scw/ui";
import { useQuery } from "@tanstack/react-query";
import { Alert, Input, Tag } from "antd";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { milestoneDecisionPath } from "@/features/milestones/api";
import { Can, withPermission } from "@/shared/auth/Can";
import { useSession } from "@/shared/auth/session";
import { formatNumber } from "@/shared/lib/format";
import { OriginTag } from "@/shared/ui/DomainTags";
import { Money } from "@/shared/ui/Money";
import {
  auditApi,
  exceptionStates,
  type ExceptionQueueRow,
  type ExceptionState,
} from "../api";
import { AuditTable, Result, Screen } from "../audit-ui";
import styles from "../Audit.module.css";

const tabs = ["ALL", ...exceptionStates] as const;
type Tab = (typeof tabs)[number];

function ExceptionQueuePage() {
  const { t } = useTranslation("audit");
  const { t: td } = useTranslation("domain");
  const { user } = useSession();
  const [page, setPage] = useState(1);
  const [tab, setTab] = useState<Tab>("ALL");
  const [search, setSearch] = useState("");
  const query = search.trim();
  const list = useQuery({
    queryKey: [
      "audit",
      "exceptions",
      user?.organizationId,
      user?.id,
      page,
      tab,
      query,
    ],
    queryFn: ({ signal }) => auditApi.exceptions(page, tab, query, signal),
  });
  const noEndpoint =
    list.error instanceof ApiError && list.error.status === 404;
  const count = (state: ExceptionState) =>
    list.data?.facets.state.find((facet) => facet.value === state)?.count ?? 0;
  const detailsPath = (row: ExceptionQueueRow) =>
    milestoneDecisionPath(row.contract.id, row.milestone.sequence) +
    "#exceptions";
  const proposalList = (requests: ExceptionQueueRow["requests"]) => (
    <ul className={styles.exceptionItems}>
      {requests.map((request) => (
        <li key={request.id}>
          <span>
            <Tag
              color={
                request.status === "APPROVED"
                  ? "success"
                  : request.status === "REJECTED"
                    ? "error"
                    : "warning"
              }
            >
              {t(`exceptions.state.${request.status}`)}
            </Tag>
          </span>
          <span>{request.reason}</span>
          <small className={styles.muted}>{request.proposedBy.name}</small>
        </li>
      ))}
    </ul>
  );
  const columns: DataTableColumn<ExceptionQueueRow>[] = [
    {
      key: "milestone",
      title: t("exceptions.columns.milestone"),
      render: (_, row) => (
        <div className={styles.record}>
          <strong>
            {row.contract.code} ·{" "}
            {td("milestoneNo", { no: row.milestone.sequence })}
          </strong>
          <span>
            {row.milestone.name} · {row.contract.title}
          </span>
          <small className={styles.muted}>
            {row.contract.buyer.name} ↔ {row.contract.supplier.name}
          </small>
          <span>
            <OriginTag origin={row.contract.origin} />
          </span>
        </div>
      ),
    },
    {
      key: "reason",
      title: t("exceptions.columns.reason"),
      render: (_, row) => (
        <div className={styles.record}>
          <span>
            <Tag
              color={
                row.state === "DECIDED"
                  ? "success"
                  : row.state === "PROPOSED"
                    ? "warning"
                    : "default"
              }
            >
              {t(`exceptions.tiles.${row.state}`)}
            </Tag>
          </span>
          {row.reasonCode
            ? td(`reason.${row.reasonCode}`, { defaultValue: row.reasonCode })
            : "—"}
        </div>
      ),
    },
    {
      key: "events",
      title: t("exceptions.columns.events"),
      render: (_, row) =>
        row.candidates.length ? (
          <ul className={styles.exceptionItems}>
            {row.candidates.map(({ id, eventType, documentId }) => (
              <li key={id}>
                {td(`eventType.${eventType}`, { defaultValue: eventType })}
                <small className={styles.muted}>{documentId ?? id}</small>
              </li>
            ))}
          </ul>
        ) : (
          "—"
        ),
    },
    {
      key: "requests",
      title: t("exceptions.columns.requests"),
      render: (_, row) => {
        const [latest, ...history] = row.requests;
        if (!latest) return "—";
        return (
          <>
            {proposalList([latest])}
            {history.length > 0 && (
              <details className={styles.exceptionHistory}>
                <summary>{t("exceptions.previousProposals")}</summary>
                {proposalList(history)}
              </details>
            )}
          </>
        );
      },
    },
    {
      key: "amount",
      title: t("exceptions.columns.amount"),
      align: "right",
      width: 120,
      render: (_, row) => (
        <Money value={row.milestone.plannedVnd} context="full" />
      ),
    },
  ];

  return (
    <Screen
      title={t("exceptions.title")}
      refresh={() => void list.refetch()}
      refreshing={list.isFetching && !list.isPending}
    >
      <div className={styles.toolbar}>
        <Input
          className={styles.exceptionSearch}
          allowClear
          maxLength={200}
          prefix={<SearchOutlined aria-hidden />}
          placeholder={t("exceptions.searchPlaceholder")}
          aria-label={t("exceptions.searchLabel")}
          value={search}
          onChange={(event) => {
            setPage(1);
            setSearch(event.target.value);
          }}
        />
      </div>
      {noEndpoint ? (
        <Alert
          type="info"
          showIcon
          title={t("exceptions.unavailable")}
          description={
            <div className={styles.exceptionNotice}>
              <span>{t("exceptions.perMilestone")}</span>
              <Can permission="contracts:read">
                <Link to="/execution/contracts">
                  {t("exceptions.openExecution")}
                </Link>
              </Can>
            </div>
          }
        />
      ) : (
        <Result
          pending={false}
          failed={list.isError}
          retry={() => void list.refetch()}
        >
          <div
            className={styles.exceptionTable}
            data-testid={list.isSuccess ? "exception-queue" : undefined}
          >
            <AuditTable<ExceptionQueueRow>
              rowKey={(row) => row.milestone.id}
              dataSource={list.data?.items}
              loading={list.isPending}
              emptyText={t(
                list.isPending ? "tv6.loading" : "exceptions.noResults",
              )}
              pagination={{
                current: page,
                pageSize: list.data?.limit ?? 20,
                total: list.data?.total ?? 0,
                showSizeChanger: false,
              }}
              onPaginationChange={({ current }) => setPage(current ?? 1)}
              columns={columns}
              scroll={{ x: 860 }}
              tabs={tabs.map((key) => {
                const label = t(
                  key === "ALL" ? "filters.all" : `exceptions.tiles.${key}`,
                );
                return {
                  key,
                  label: list.data
                    ? t("exceptions.tabCount", {
                        label,
                        formatted: formatNumber(
                          key === "ALL" ? list.data.scopeTotal : count(key),
                        ),
                      })
                    : label,
                };
              })}
              activeTab={tab}
              onTabChange={(key) => {
                const selected = tabs.find((value) => value === key);
                if (!selected) return;
                setPage(1);
                setTab(selected);
              }}
              showActions
              customActions={(row) => (
                <Can permission="contracts:read">
                  <Link to={detailsPath(row)}>
                    <EyeOutlined aria-hidden /> {t("exceptions.open")}
                  </Link>
                </Can>
              )}
            />
          </div>
        </Result>
      )}
    </Screen>
  );
}

export default withPermission(ExceptionQueuePage, "exceptions:read");

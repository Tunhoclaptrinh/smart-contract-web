import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Alert, Button, Space, Tooltip, Typography } from "antd";
import {
  ArrowRightOutlined,
  EditOutlined,
  EyeOutlined,
} from "@ant-design/icons";
import { DataTable, PageContainer } from "@scw/ui";
import { usePermission, withPermission } from "@/shared/auth/Can";
import { useCurrentUser } from "@/shared/auth/session";
import { AppPage } from "@/shared/layout/AppPage";
import { formatDate, formatMoney } from "@/shared/lib/format";
import { useListQuery } from "@/shared/lib/useListQuery";
import { PageState } from "@/shared/ui/PageState";
import { TableRowActions } from "@/shared/ui/TableRowActions";
import { ToneTag } from "@/shared/ui/ToneTag";
import { listContracts } from "../api";
import { formatDay } from "../lib/dates";
import { isState } from "../lib/listing";
import { STATE_TONE, isEditableDraft, partyOf } from "../lib/states";
import {
  CONTRACT_STATES,
  type ContractState,
  type ContractSummary,
} from "../types";

/**
 * Contracts the user is a member of (`GET /contracts`). A supplier sees a contract only once the
 * buyer sent it for review (BR-A01); the service decides, the screen shows what it gets. The state
 * tabs and the search are the service's filters, so the rows and the total always match.
 */
function ContractListPage() {
  const { t } = useTranslation("contracts");
  const { t: td } = useTranslation("domain");
  const user = useCurrentUser();
  const list = useListQuery<ContractSummary>({
    syncUrl: true,
    key: ["contracts", user.id],
    fetch: listContracts,
    sort: { by: "updatedAt", order: "desc" },
  });
  const { filters, setFilter } = list;
  // The service's own rule: the party is the user's company, never the role (BR-A01).
  const party = useCallback(
    (c: ContractSummary) => partyOf(user.organizationId, c),
    [user.organizationId],
  );
  // Supplier-side accounts are told why the list is shorter than the buyer's.
  const supplierView = user.role === "SUPPLIER";
  const navigate = useNavigate();
  const canDraft = usePermission("contracts:draft-write");
  /** The buyer drafter goes on with a draft, or one the supplier sent back. */
  const draftPath = useCallback(
    (c: ContractSummary) =>
      canDraft && party(c) === "BUYER" && isEditableDraft(c.state)
        ? `/contracts/new?draft=${encodeURIComponent(c.id)}`
        : null,
    [canDraft, party],
  );

  const columns = useMemo(
    () => [
      {
        key: "contract",
        title: t("contractList.table.columns.contract"),
        render: (_: unknown, c: ContractSummary) => (
          <>
            <Typography.Text strong style={{ whiteSpace: "nowrap" }}>
              {c.code}
            </Typography.Text>
            <div>{c.title}</div>
            <Typography.Text type="secondary" style={{ fontSize: 13 }}>
              {td(`contractType.${c.type}`)}
            </Typography.Text>
          </>
        ),
      },
      {
        key: "counterparty",
        title: t("contractList.table.columns.counterparty"),
        // The other company; a reader of neither (an auditor) sees both, buyer first.
        render: (_: unknown, c: ContractSummary) => {
          const mine = party(c);
          if (mine === "BUYER") return c.supplierId;
          if (mine === "SUPPLIER") return c.organizationId;
          return `${c.organizationId} / ${c.supplierId}`;
        },
      },
      {
        key: "valueVnd",
        dataIndex: "valueVnd",
        title: t("contractList.table.columns.value"),
        align: "right" as const,
        render: (value: string) => {
          const full = formatMoney(value, "full");
          return (
            <Tooltip title={full}>
              <span
                style={{ fontVariantNumeric: "tabular-nums" }}
                aria-label={full}
              >
                {formatMoney(value, "compact")}
              </span>
            </Tooltip>
          );
        },
      },
      {
        key: "term",
        title: t("contractList.table.columns.term"),
        render: (_: unknown, c: ContractSummary) =>
          `${formatDay(c.startDate)} – ${formatDay(c.endDate)}`,
      },
      {
        key: "state",
        dataIndex: "state",
        title: t("contractList.table.columns.status"),
        render: (state: ContractState) => (
          <ToneTag tone={STATE_TONE[state]}>{t(`status.${state}`)}</ToneTag>
        ),
      },
      {
        key: "updatedAt",
        dataIndex: "updatedAt",
        title: t("contractList.table.columns.updated"),
        render: (value: string) => formatDate(value),
      },
    ],
    [party, t, td],
  );

  const tabs = useMemo(
    () => [
      { key: "ALL", label: t("contractList.tabs.ALL") },
      ...CONTRACT_STATES.map((key) => ({
        key,
        label: t(`status.${key}`),
      })),
    ],
    [t],
  );

  const customActions = useCallback(
    (c: ContractSummary) => {
      const path = draftPath(c);
      return (
        <TableRowActions
          primary={{
            label: t("contractList.actions.open"),
            icon: <EyeOutlined />,
            tone: "neutral",
            onClick: () => navigate(`/contracts/${encodeURIComponent(c.id)}`),
          }}
          menu={
            path
              ? [
                  {
                    key: "continueDraft",
                    label: t("contractList.actions.continueDraft"),
                    icon: <EditOutlined />,
                    onClick: () => navigate(path),
                  },
                ]
              : undefined
          }
          moreLabel={t("contractList.actions.more")}
        />
      );
    },
    [draftPath, navigate, t],
  );
  const chosen = filters.state?.length === 1 ? filters.state[0] : undefined;
  const activeTab = isState(chosen) ? chosen : "ALL";

  return (
    <AppPage
      active="contracts"
      breadcrumb={[{ label: t("breadcrumb.contracts") }]}
    >
      <PageContainer>
        <Space orientation="vertical" size={12} style={{ width: "100%" }}>
          {supplierView ? (
            <Alert
              type="info"
              showIcon
              title={t("contractList.supplierNotice")}
            />
          ) : null}
          {/* On a failed load the previous rows would sit under the new tab: show only the error. */}
          {list.result.isError ? (
            <div data-testid="contract-list-error">
              <PageState
                kind="error"
                onRetry={() => void list.result.refetch()}
              />
            </div>
          ) : null}
          <DataTable<ContractSummary>
            mobileCards
            hideCard
            rowKey="id"
            scroll={{ x: 960 }}
            columns={columns}
            {...list.table}
            dataSource={list.result.isError ? [] : list.table.dataSource}
            tabs={tabs}
            activeTab={activeTab}
            onTabChange={(key) =>
              setFilter("state", key === "ALL" ? undefined : [key])
            }
            searchPlaceholder={t("contractList.filters.searchCode")}
            showActions
            actionsWidth={88}
            customActions={customActions}
            extra={
              canDraft ? (
                <Button
                  type="link"
                  icon={<ArrowRightOutlined />}
                  iconPlacement="end"
                  onClick={() => navigate("/contracts/new")}
                  data-testid="new-contract-link"
                >
                  {t("contractList.newDraft")}
                </Button>
              ) : null
            }
          />
        </Space>
      </PageContainer>
    </AppPage>
  );
}

export default withPermission(ContractListPage, "contracts:read");

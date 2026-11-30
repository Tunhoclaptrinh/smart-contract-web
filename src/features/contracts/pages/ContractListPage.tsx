import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Alert, Button, Space, Typography } from "antd";
import {
  ArrowRightOutlined,
  EditOutlined,
  FileSearchOutlined,
} from "@ant-design/icons";
import { DataTable, PageContainer } from "@scw/ui";
import { usePermission, withPermission } from "@/shared/auth/Can";
import { useCurrentUser } from "@/shared/auth/session";
import { AppPage } from "@/shared/layout/AppPage";
import { formatDate, formatDecimalString } from "@/shared/lib/format";
import { useListQuery } from "@/shared/lib/useListQuery";
import { ClickableCell } from "@/shared/ui/ClickableCell";
import { PageState } from "@/shared/ui/PageState";
import { TableRowActions } from "@/shared/ui/TableRowActions";
import { ToneTag } from "@/shared/ui/ToneTag";
import { listContracts } from "../api";
import {
  STATE_TONE,
  isEditableDraft,
  isOpenForReview,
  partyOf,
} from "../lib/states";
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
  const navigate = useNavigate();
  const canDraft = usePermission("contracts:draft-write");
  const list = useListQuery<ContractSummary>({
    syncUrl: true,
    key: ["contracts", user.id],
    fetch: listContracts,
    sort: { by: "updatedAt", order: "desc" },
  });
  const { filters, setFilter } = list;
  // The service's own rule: the party is the user's company, never the role (BR-A01).
  const party = (c: ContractSummary) => partyOf(user.organizationId, c);
  const supplierView = user.role === "SUPPLIER";

  /** The row's next screen: the buyer drafter continues a draft, everyone else reviews it. */
  const nextPath = (c: ContractSummary) =>
    canDraft && party(c) === "BUYER" && isEditableDraft(c.state)
      ? `/contracts/new?draft=${encodeURIComponent(c.id)}`
      : `/contracts/${encodeURIComponent(c.id)}/review`;
  const primaryAction = (c: ContractSummary) => {
    const draft = nextPath(c).startsWith("/contracts/new");
    return {
      label: t(
        draft
          ? "contractList.actions.continueDraft"
          : isOpenForReview(c.state)
            ? "contractList.actions.review"
            : "contractList.actions.open",
      ),
      icon: draft ? <EditOutlined /> : <FileSearchOutlined />,
      tone: draft ? ("primary" as const) : ("neutral" as const),
      onClick: () => navigate(nextPath(c)),
    };
  };

  const columns = [
    {
      key: "contract",
      title: t("contractList.table.columns.contract"),
      render: (_: unknown, c: ContractSummary) => (
        <ClickableCell onOpen={() => navigate(nextPath(c))}>
          <Typography.Text strong style={{ whiteSpace: "nowrap" }}>
            {c.code}
          </Typography.Text>
          <div>{c.title}</div>
          <Typography.Text type="secondary" style={{ fontSize: 13 }}>
            {td(`contractType.${c.type}`)}
          </Typography.Text>
        </ClickableCell>
      ),
    },
    {
      key: "counterparty",
      title: t("contractList.table.columns.counterparty"),
      // The other company: the buyer for the supplier's people, the supplier for everyone else.
      render: (_: unknown, c: ContractSummary) =>
        party(c) === "SUPPLIER" ? c.organizationId : c.supplierId,
    },
    {
      key: "valueMillion",
      dataIndex: "valueMillion",
      title: t("contractList.table.columns.value"),
      align: "right" as const,
      render: (value: string) => formatDecimalString(value),
    },
    {
      key: "term",
      title: t("contractList.table.columns.term"),
      render: (_: unknown, c: ContractSummary) =>
        `${formatDate(c.startDate)} – ${formatDate(c.endDate)}`,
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
  ];
  const activeTab =
    filters.state?.length === 1 ? String(filters.state[0]) : "ALL";

  return (
    <AppPage
      active="contracts"
      breadcrumb={[{ label: t("breadcrumb.contracts") }]}
    >
      <PageContainer>
        <Space direction="vertical" size={12} style={{ width: "100%" }}>
          {supplierView ? (
            <Alert
              type="info"
              showIcon
              title={t("contractList.supplierNotice")}
            />
          ) : null}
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
            tabs={[
              { key: "ALL", label: t("contractList.tabs.ALL") },
              ...CONTRACT_STATES.map((key) => ({
                key,
                label: t(`status.${key}`),
              })),
            ]}
            activeTab={activeTab}
            onTabChange={(key) =>
              setFilter("state", key === "ALL" ? undefined : [key])
            }
            searchPlaceholder={t("contractList.filters.searchCode")}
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
            actionsWidth={104}
            customActions={(c) => (
              <TableRowActions primary={primaryAction(c)} />
            )}
          />
        </Space>
      </PageContainer>
    </AppPage>
  );
}

export default withPermission(ContractListPage, "contracts:read");

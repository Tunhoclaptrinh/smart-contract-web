import "../registerLocales";
import { demoContractTitle } from "../lib/demo-contract-title";
import { TableRowActions } from "@/shared/ui/TableRowActions";
import { ClickableCell } from "@/shared/ui/ClickableCell";
import { STAT_TONE } from "@/shared/ui/statTone";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Alert, Button, Progress, Space, Typography } from "antd";
import type { MenuProps } from "antd";
import {
  ArrowRightOutlined,
  AuditOutlined,
  EditOutlined,
  EyeOutlined,
  FileSearchOutlined,
  SafetyCertificateOutlined,
} from "@ant-design/icons";
import {
  DataTable,
  PageContainer,
  type FilterConfig,
  type StatisticsItem,
} from "@scw/ui";
import { usePermission, withPermission } from "@/shared/auth/Can";
import { useCurrentUser } from "@/shared/auth/session";
import { AppPage } from "@/shared/layout/AppPage";
import { useListQuery } from "@/shared/lib/useListQuery";
import { statSpan } from "@/shared/lib/statLayout";
import { columnSearch } from "@/shared/ui/columnSearch";
import { OriginTag } from "@/shared/ui/DomainTags";
import { Money } from "@/shared/ui/Money";
import { ToneTag } from "@/shared/ui/ToneTag";
import { listContracts } from "../api";
import { problemOf } from "../lib/draftForm";
import { useErrorText } from "../lib/errorText";
import { useContractTypes } from "../hooks/useCatalog";
import { GuideButton } from "@/features/milestones/components/GuideButton";
import { listSigningSessions, signingKeys } from "@/features/signing/api";
import { ContractModal } from "../components/ContractModal";
import { useOrganizationNames } from "../hooks/useOrganizationNames";
import { contractOpenPath } from "../lib/contractPaths";
import { STATE_TONE, WAITING_ON, isEditableDraft } from "../lib/states";
import {
  CONTRACT_STATES,
  type ContractState,
  type ContractSummary,
} from "../types";

/**
 * The tiles above the list, on the states of the contract service: the caller's turn first,
 * then drafts, review, changes asked, agreed and running. Each counts from the service's facets.
 */
type Tile = "YOUR_TURN" | ContractState;
const tiles: Array<{
  key: Tile;
  statuses: ContractState[] | null;
  bg: string;
  value: string;
}> = [
  { key: "YOUR_TURN", statuses: null, ...STAT_TONE.blue },
  { key: "DRAFT", statuses: ["DRAFT"], ...STAT_TONE.violet },
  { key: "IN_REVIEW", statuses: ["IN_REVIEW"], ...STAT_TONE.sky },
  {
    key: "CHANGES_REQUESTED",
    statuses: ["CHANGES_REQUESTED"],
    ...STAT_TONE.amber,
  },
  { key: "AGREED", statuses: ["AGREED", "SIGNING"], ...STAT_TONE.indigo },
  { key: "ACTIVE", statuses: ["ACTIVE"], ...STAT_TONE.green },
];

const sameSet = (a: readonly unknown[] = [], b: readonly unknown[] = []) =>
  a.length === b.length && a.every((x) => b.includes(x));

const isSigning = (c: ContractSummary) =>
  c.state === "AGREED" || c.state === "SIGNING";

/**
 * Contracts in the user's scope, read page by page from the API. Search, the filter builder, the column filters, the tiles, the tabs and
 * the sort are one query (the chassis list engine on the contract service), so the rows, the
 * total and the export always match what is on screen. A supplier sees a contract only once it
 * was sent for review (BR-A01).
 */
function ContractListPage() {
  // Names of the types the administrator added, registered before the page draws them.
  useContractTypes();
  const { t } = useTranslation("contracts");
  const { t: td } = useTranslation("domain");
  const errorText = useErrorText();
  const user = useCurrentUser();
  const navigate = useNavigate();
  const [detail, setDetail] = useState<ContractSummary>();
  const list = useListQuery<ContractSummary>({
    syncUrl: true,
    auditExport: "contracts",
    key: ["contracts", user.id],
    fetch: listContracts,
    sort: { by: "contract", order: "asc" },
  });
  const { filters, setFilter } = list;
  const facets = list.data?.facets ?? {};
  const supplierView = user.role === "SUPPLIER";
  // The other party of the contract: the buyer for a supplier, the supplier for everyone else.
  const partnerKey = supplierView ? "buyer" : "supplier";
  // The name stored with the contract; before the supplier confirms, the company directory.
  const nameOf = useOrganizationNames();
  const partnerOf = (c: ContractSummary) =>
    supplierView
      ? (c.buyerName ?? nameOf(c.organizationId))
      : (c.supplierName ?? nameOf(c.supplierId));
  const canUpload = usePermission("contracts:draft-write");
  const canSign = usePermission("signing:sign");
  const canViewSigning = usePermission("signing:verify");
  const canStartSigning = usePermission("documents:upload");
  const sessions = useQuery({
    queryKey: [...signingKeys.list(), user.id],
    queryFn: ({ signal }) => listSigningSessions(signal),
    enabled: canViewSigning && Boolean(list.data?.items.some(isSigning)),
    refetchInterval: 5000,
  });
  const sessionsByContract = new Map(
    sessions.data?.map((session) => [session.contractId, session]),
  );
  const isMyTurn = (c: ContractSummary) => {
    if (!isSigning(c)) return Boolean(c.yourTurn);
    if (!canSign || !canViewSigning || !sessions.isSuccess) return false;
    const session = sessionsByContract.get(c.id);
    return session
      ? session.status === "IN_PROGRESS" && session.userStepStatus === "CURRENT"
      : c.state === "AGREED" && Boolean(c.yourTurn) && canStartSigning;
  };

  const count = (key: string, value: string | boolean) =>
    facets[key]?.find((f) => String(f.value) === String(value))?.count ?? 0;
  const tileSelected = (tile: (typeof tiles)[number]) =>
    tile.statuses
      ? sameSet(filters.status, tile.statuses)
      : filters.yourTurn?.[0] === true;
  const statistics: StatisticsItem[] = tiles.map((tile, index) => ({
    colSpan: statSpan(index, tiles.length),
    title: t(`contractList.tiles.${tile.key}`),
    value: tile.statuses
      ? tile.statuses.reduce((sum, s) => sum + count("status", s), 0)
      : count("yourTurn", true),
    backgroundColor: tile.bg,
    valueColor: tile.value,
    selected: tileSelected(tile),
    onClick: () =>
      tile.statuses
        ? setFilter("status", tileSelected(tile) ? undefined : tile.statuses)
        : setFilter("yourTurn", tileSelected(tile) ? undefined : [true]),
  }));
  const options = (key: string, label: (value: string) => string) =>
    (facets[key] ?? []).map((f) => ({
      value: String(f.value),
      label: label(String(f.value)),
    }));
  const filterConfig: FilterConfig[] = [
    {
      key: partnerKey,
      label: t(`contractList.table.columns.${partnerKey}`),
      type: "select",
      operators: ["eq"],
      options: options(partnerKey, (v) => v),
    },
    {
      key: "type",
      label: t("contractList.filters.typeLabel"),
      type: "select",
      operators: ["eq"],
      options: options("type", (v) => td(`contractType.${v}`)),
    },
    {
      key: "policy",
      label: t("contractList.filters.policyLabel"),
      type: "select",
      operators: ["eq"],
      options: options("policy", (v) => td(`policy.${v}`)),
    },
  ];

  const waitingText = (c: ContractSummary) => {
    if (isSigning(c)) {
      const sessionStatus = sessionsByContract.get(c.id)?.status;
      if (sessionStatus === "CHANGES_REQUIRED")
        return t("contractList.waiting.signingChanges");
      if (sessionStatus === "COMPLETED")
        return t("contractList.waiting.activation");
    }
    const on = WAITING_ON[c.state];
    if (!on) return td("next.NONE");
    return isMyTurn(c)
      ? t(`contractList.waiting.mine.${on}`)
      : t(`contractList.waiting.${on}`);
  };
  const menuFor = (c: ContractSummary): MenuProps["items"] => [
    {
      key: "detail",
      icon: <EyeOutlined />,
      label: t("contractList.actions.detail"),
      onClick: () => setDetail(c),
    },
    {
      key: "open",
      icon: <FileSearchOutlined />,
      label: t("contractList.actions.open"),
      onClick: () => navigate(contractOpenPath(c)),
    },
    ...(c.state === "ACTIVE"
      ? [
          {
            key: "record",
            icon: <FileSearchOutlined />,
            label: t("contractList.modal.openPage"),
            onClick: () => navigate(`/contracts/${encodeURIComponent(c.id)}`),
          },
          {
            key: "verify",
            icon: <SafetyCertificateOutlined />,
            label: t("contractList.actions.verify"),
            onClick: () => navigate(`/verify/${c.id}`),
          },
        ]
      : []),
    ...(supplierView
      ? []
      : [
          {
            key: "activity",
            icon: <AuditOutlined />,
            label: t("contractList.actions.activity"),
            onClick: () => navigate(`/activity-log?contract=${c.id}`),
          },
        ]),
  ];
  const primaryAction = (c: ContractSummary) => {
    if (c.state === "ACTIVE") return null;
    if (isEditableDraft(c.state) && c.yourTurn)
      return {
        label: t("contractList.actions.completeDraft"),
        to: `/contracts/new?draft=${c.id}`,
        tone: "primary" as const,
      };
    if (isSigning(c)) {
      if (!canViewSigning) return null;
      const myTurn = isMyTurn(c);
      return {
        label: t(
          myTurn
            ? "contractList.actions.signNow"
            : "contractList.actions.viewSigning",
        ),
        to: `/contracts/${encodeURIComponent(c.id)}/signing`,
        tone: myTurn ? ("success" as const) : ("neutral" as const),
      };
    }
    if (c.yourTurn)
      return {
        label: t("contractList.actions.act"),
        to: `/contracts/${c.id}`,
        tone: "primary" as const,
      };
    return null;
  };

  const columns = [
    {
      ...list.column("contract"),
      title: t("contractList.table.columns.contract"),
      sorter: true,
      ...columnSearch(),
      render: (_: unknown, c: ContractSummary) => (
        <ClickableCell onOpen={() => setDetail(c)}>
          <Space size={6} wrap>
            <Typography.Text strong style={{ whiteSpace: "nowrap" }}>
              {c.code}
            </Typography.Text>
            <OriginTag origin="APP" />
          </Space>
          <div>{demoContractTitle(c.title, c.id)}</div>
          <Typography.Text type="secondary" style={{ fontSize: 13 }}>
            {td(`contractType.${c.type}`)}
          </Typography.Text>
        </ClickableCell>
      ),
    },
    {
      ...list.column(partnerKey),
      title: t(`contractList.table.columns.${partnerKey}`),
      sorter: true,
      filters: options(partnerKey, (v) => v).map((o) => ({
        text: o.label,
        value: o.value,
      })),
      filterMultiple: false,
      filterSearch: true,
      render: (_: unknown, c: ContractSummary) => partnerOf(c),
    },
    {
      ...list.column("valueVnd"),
      dataIndex: "valueVnd",
      title: t("contractList.table.columns.value"),
      align: "right" as const,
      sorter: true,
      render: (v: string) => <Money value={v} context="full" />,
    },
    {
      key: "progress",
      title: t("contractList.table.columns.progress"),
      width: 200,
      // The milestones are carried out in execution (TV4) once the contract is active.
      render: (_: unknown, c: ContractSummary) =>
        c.state === "ACTIVE" ? (
          <div style={{ paddingInlineEnd: 16 }}>
            <Progress percent={0} showInfo={false} size="small" />
            <Typography.Text type="secondary" style={{ fontSize: 13 }}>
              {t("contractList.progress.noExecution")}
            </Typography.Text>
          </div>
        ) : (
          <Typography.Text type="secondary">
            {t("contractList.modal.noExecution")}
          </Typography.Text>
        ),
    },
    {
      ...list.column("status"),
      dataIndex: "state",
      title: t("contractList.table.columns.status"),
      filters: CONTRACT_STATES.map((value) => ({
        text: t(`status.${value}`),
        value,
      })),
      render: (s: ContractState) => (
        <ToneTag tone={STATE_TONE[s]}>{t(`status.${s}`)}</ToneTag>
      ),
    },
    {
      key: "nextDue",
      title: t("contractList.table.columns.waiting"),
      render: (_: unknown, c: ContractSummary) => (
        <span>
          {isMyTurn(c) ? (
            <Typography.Text strong style={{ color: "var(--color-primary)" }}>
              {t("contractList.waiting.you")}{" "}
            </Typography.Text>
          ) : null}
          {waitingText(c)}
        </span>
      ),
    },
  ];

  // Each table column exports what it shows; a column that bundles several facts exports each.
  const onExport = list.exporter(
    columns,
    {
      contract: (c) => ({
        [t("contractList.table.columns.contract")]: c.code,
        [t("contractList.detail.title")]: c.title,
        [t("contractList.filters.typeLabel")]: td(`contractType.${c.type}`),
        [t("contractList.filters.policyLabel")]: c.approvalPolicy
          ? td(`policy.${c.approvalPolicy}`)
          : "",
      }),
      buyer: (c) => c.buyerName ?? c.organizationId,
      supplier: (c) => c.supplierName ?? c.supplierId,
      valueVnd: (c) => c.valueVnd,
      status: (c) => t(`status.${c.state}`),
      nextDue: (c) => waitingText(c),
    },
    "contracts",
  );
  const activeTab =
    filters.status?.length === 1 ? String(filters.status[0]) : "ALL";
  const presentTabs = CONTRACT_STATES.filter((state) => count("status", state));

  return (
    <AppPage
      extra={<GuideButton topic="contracts" />}
      active="contracts"
      breadcrumb={[{ label: t("breadcrumb.contracts") }]}
    >
      <PageContainer>
        {supplierView ? (
          <Alert
            type="info"
            showIcon
            title={t("contractList.supplierNotice")}
            style={{ marginBottom: 12 }}
          />
        ) : null}
        {list.result.isError ? (
          <Alert
            type="error"
            showIcon
            title={t("contractList.loadError")}
            description={errorText(problemOf(list.result.error).code)}
          />
        ) : null}
        <DataTable<ContractSummary>
          mobileCards
          columnSettings={{ storageKey: "contracts" }}
          hideCard
          rowKey="id"
          // Every column fits a 1280 px screen beside the menu, the full VND amount included.
          scroll={{ x: 950 }}
          columns={columns.map((column) => ({
            ...column,
            width:
              (
                {
                  contract: 250,
                  buyer: 125,
                  supplier: 125,
                  valueVnd: 130,
                  progress: 100,
                  status: 115,
                  nextDue: 125,
                } as Record<string, number>
              )[String(column.key)] ?? 200,
          }))}
          {...list.table}
          statisticsData={statistics}
          tabs={[
            { key: "ALL", label: t("contractList.tabs.ALL") },
            ...presentTabs.map((key) => ({
              key,
              label: t(`status.${key}`),
            })),
          ]}
          activeTab={activeTab}
          onTabChange={(key) =>
            setFilter("status", key === "ALL" ? undefined : [key])
          }
          searchPlaceholder={t("contractList.filters.searchPlaceholder")}
          filters={filterConfig}
          exportable
          exportFilename="contracts"
          onExport={(options) => void onExport(options)}
          extra={
            canUpload ? (
              <Button
                type="link"
                icon={<ArrowRightOutlined />}
                iconPlacement="end"
                onClick={() => navigate("/contracts/new")}
                data-testid="upload-contract-link"
              >
                {t("contractList.newDraft")}
              </Button>
            ) : null
          }
          actionsWidth={104}
          customActions={(c) => {
            const action = primaryAction(c);
            return (
              <TableRowActions
                primary={{
                  label: action?.label ?? t("contractList.actions.open"),
                  icon: action ? <EditOutlined /> : <FileSearchOutlined />,
                  tone: action?.tone ?? "neutral",
                  onClick: () => navigate(action?.to ?? contractOpenPath(c)),
                }}
                menu={menuFor(c)}
                moreLabel={t("contractList.actions.more")}
              />
            );
          }}
        />
      </PageContainer>
      <ContractModal
        contract={detail}
        statusTag={(c) => (
          <ToneTag tone={STATE_TONE[c.state]}>{t(`status.${c.state}`)}</ToneTag>
        )}
        onClose={() => setDetail(undefined)}
      />
    </AppPage>
  );
}

export default withPermission(ContractListPage, "contracts:read");

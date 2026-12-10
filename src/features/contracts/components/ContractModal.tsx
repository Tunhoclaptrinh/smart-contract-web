import "../registerLocales";
import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useEvidenceTypes } from "../hooks/useCatalog";
import { useNavigate } from "react-router-dom";
import {
  Alert,
  Button,
  Descriptions,
  Progress,
  Space,
  Table,
  Tabs,
  Tag,
  Tooltip,
  Typography,
} from "antd";
import {
  ArrowRightOutlined,
  FormOutlined,
  SafetyCertificateOutlined,
  StopOutlined,
} from "@ant-design/icons";
import { ConfirmModal } from "@scw/ui";
import { usePermission } from "@/shared/auth/Can";
import { useCurrentUser } from "@/shared/auth/session";
import { contractHeading } from "@/shared/lib/domain";
import { formatDate, formatDateTime } from "@/shared/lib/format";
import { OriginTag } from "@/shared/ui/DomainTags";
import { ExpandableModal } from "@/shared/ui/ExpandableModal";
import { Money } from "@/shared/ui/Money";
import { PageState } from "@/shared/ui/PageState";
import { getContract } from "../api";
import { useOrganizationNames } from "../hooks/useOrganizationNames";
import { contractOpenPath } from "../lib/contractPaths";
import { isEditableDraft, partyOf } from "../lib/states";
import type { ContractSummary, Milestone } from "../types";

/** One business event of the contract; execution (TV4) records them. */
interface EventRow {
  id: string;
  at: string;
  type: string;
  recordedBy?: string;
}

/**
 * Quick view of a contract in a modal that can fill the screen: terms, milestones with the engine's
 * decision, people and events. Contracts are workflow records, so there is no generic edit or
 * delete; a draft continues in the upload wizard and an unsigned sequence can be cancelled.
 *
 * The terms and people come from `GET /contracts/{id}`;
 * the payment figures, each milestone's state and payable amount, and the events are execution's
 * (TV4) once the contract runs, so they read "not started" until then. Cancelling the signing
 * sequence has no API yet (signing, TV3): the button stays, disabled, with the reason.
 */
export function ContractModal({
  contract,
  statusTag,
  onClose,
}: {
  contract?: ContractSummary;
  statusTag: (contract: ContractSummary) => ReactNode;
  onClose: () => void;
}) {
  const { t } = useTranslation("contracts");
  const { t: td } = useTranslation("domain");
  // Registers the catalogue's document names (`domain:eventType.<code>`).
  useEvidenceTypes();
  const navigate = useNavigate();
  const user = useCurrentUser();
  const hasPermission = usePermission;
  const canCancelSigning = hasPermission("signing:cancel");
  const canDraft = hasPermission("contracts:draft-write");
  const nameOf = useOrganizationNames();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const id = contract?.id ?? "";
  const overview = useQuery({
    queryKey: ["contract", id],
    queryFn: () => getContract(id),
    enabled: !!contract,
  });
  const data = overview.data;
  // Awaiting signatures with nobody signed yet is SIGNING.
  const canCancel = contract?.state === "SIGNING" && canCancelSigning;
  const canCompleteDraft =
    !!contract &&
    isEditableDraft(contract.state) &&
    canDraft &&
    partyOf(user.organizationId, contract) === "BUYER";
  const buyerName = data?.buyerName ?? nameOf(contract?.organizationId ?? "");
  const supplierName = data?.supplierName ?? nameOf(contract?.supplierId ?? "");
  const notStarted = (
    <Typography.Text type="secondary">
      {t("contractList.modal.noExecution")}
    </Typography.Text>
  );

  const milestoneColumns = [
    {
      key: "sequence",
      title: t("contractList.modal.milestone"),
      render: (_: unknown, m: Milestone) => (
        <Space orientation="vertical" size={0}>
          <Typography.Text strong>
            {td("milestoneNo", { no: m.sequence })} ·{" "}
            {td(`milestoneType.${m.type}`, { defaultValue: m.name })}
          </Typography.Text>
        </Space>
      ),
    },
    {
      key: "due",
      title: t("contractList.modal.due"),
      render: (_: unknown, m: Milestone) =>
        m.dueDate ? formatDate(m.dueDate) : "—",
    },
    {
      key: "planned",
      title: t("contractList.table.columns.value"),
      align: "right" as const,
      render: (_: unknown, m: Milestone) => (
        <Money value={m.plannedVnd} context="full" />
      ),
    },
    {
      key: "status",
      title: t("contractList.table.columns.status"),
      render: () => notStarted,
    },
    {
      key: "payable",
      title: t("contractList.modal.paid"),
      align: "right" as const,
      render: () => "—",
    },
    {
      key: "next",
      title: t("contractList.table.columns.waiting"),
      render: () => "—",
    },
  ];
  const eventColumns = [
    {
      key: "at",
      title: t("contractList.modal.at"),
      render: (_: unknown, e: EventRow) => formatDateTime(e.at),
    },
    {
      key: "type",
      title: t("contractList.modal.event"),
      render: (_: unknown, e: EventRow) => (
        <Typography.Text strong>{td(`eventType.${e.type}`)}</Typography.Text>
      ),
    },
    {
      key: "actor",
      title: t("contractList.modal.actor"),
      render: (_: unknown, e: EventRow) => e.recordedBy ?? "—",
    },
  ];
  // Execution records the events once the contract runs (TV4); none before.
  const events: EventRow[] = [];

  return (
    <>
      <ExpandableModal
        open={!!contract}
        onClose={onClose}
        title={
          contract ? (
            <Space wrap size={8}>
              <span>{contractHeading(contract)}</span>
              {statusTag(contract)}
              <OriginTag origin="APP" />
            </Space>
          ) : null
        }
        footer={
          contract ? (
            <Space wrap style={{ justifyContent: "flex-end", width: "100%" }}>
              {canCancel ? (
                <Tooltip title={t("contractList.modal.cancelUnavailable")}>
                  <Button
                    danger
                    disabled
                    icon={<StopOutlined />}
                    onClick={() => setConfirmCancel(true)}
                  >
                    {t("contractList.modal.cancelSigning")}
                  </Button>
                </Tooltip>
              ) : null}
              {canCompleteDraft ? (
                <Button
                  type="primary"
                  icon={<FormOutlined />}
                  onClick={() =>
                    navigate(
                      `/contracts/new?draft=${encodeURIComponent(contract.id)}`,
                    )
                  }
                >
                  {t("contractList.actions.completeDraft")}
                </Button>
              ) : null}
              {contract.state === "ACTIVE" ? (
                <Button
                  icon={<SafetyCertificateOutlined />}
                  onClick={() => navigate(`/verify/${contract.id}`)}
                >
                  {t("contractList.actions.verify")}
                </Button>
              ) : null}
              <Button
                type={canCompleteDraft ? "default" : "primary"}
                icon={<ArrowRightOutlined />}
                iconPlacement="end"
                onClick={() => navigate(contractOpenPath(data ?? contract))}
                data-testid="modal-open-page"
              >
                {t(
                  (data ?? contract).state === "ACTIVE"
                    ? "contractList.actions.open"
                    : "contractList.modal.openPage",
                )}
              </Button>
            </Space>
          ) : null
        }
      >
        {overview.isPending ? (
          <PageState kind="loading" />
        ) : overview.isError || !data || !contract ? (
          <PageState kind="error" onRetry={() => void overview.refetch()} />
        ) : (
          <Tabs
            items={[
              {
                key: "overview",
                label: t("contractList.modal.overview"),
                children: (
                  <Space
                    orientation="vertical"
                    size={16}
                    style={{ width: "100%" }}
                  >
                    <Descriptions
                      bordered
                      size="small"
                      column={{ xs: 1, md: 2 }}
                      items={[
                        {
                          key: "buyer",
                          label: t("contractList.table.columns.buyer"),
                          children: buyerName,
                        },
                        {
                          key: "supplier",
                          label: t("contractList.table.columns.supplier"),
                          children: supplierName,
                        },
                        {
                          key: "kind",
                          label: t("contractList.filters.typeLabel"),
                          children: td(`contractType.${contract.type}`),
                        },
                        {
                          key: "policy",
                          label: t("contractList.filters.policyLabel"),
                          children: td(`policy.${data.approvalPolicy}`),
                        },
                        {
                          key: "value",
                          label: t("contractList.table.columns.value"),
                          children: (
                            <Money value={contract.valueVnd} context="full" />
                          ),
                        },
                        {
                          key: "term",
                          label: t("contractList.modal.term"),
                          children: `${formatDate(contract.startDate)} – ${formatDate(contract.endDate)}`,
                        },
                        {
                          key: "penalty",
                          label: t("contractList.modal.penaltyTerms"),
                          children: t("contractList.modal.penaltyValue", {
                            grace: data.graceDays,
                            rate: data.penaltyRatePct,
                            cap: data.maxPenaltyPct,
                          }),
                        },
                        ...(data.paymentTermDays !== null
                          ? [
                              {
                                key: "payment",
                                label: t("contractList.modal.paymentTerms"),
                                children: t("contractList.modal.paymentValue", {
                                  days: data.paymentTermDays,
                                  rate: data.latePaymentRatePct ?? "0",
                                }),
                              },
                            ]
                          : []),
                      ]}
                    />
                    <div data-testid="modal-payment">
                      <Progress percent={0} success={{ percent: 0 }} />
                      <Space wrap size={6}>
                        <Tag color="success">
                          {t("contractList.modal.eligible")}: —
                        </Tag>
                        <Tag color="processing">
                          {t("contractList.modal.held")}: —
                        </Tag>
                        <Tag>{t("contractList.modal.transferred")}: —</Tag>
                      </Space>
                      <Alert
                        style={{ marginTop: 8 }}
                        type="info"
                        showIcon
                        title={t("contractList.modal.noExecutionHint")}
                      />
                    </div>
                  </Space>
                ),
              },
              {
                key: "milestones",
                label: t("contractList.modal.milestones", {
                  count: data.milestones.length,
                }),
                children: (
                  <Table<Milestone>
                    size="small"
                    rowKey="sequence"
                    dataSource={data.milestones}
                    columns={milestoneColumns}
                    pagination={false}
                    scroll={{ x: "max-content" }}
                    onRow={(m) => ({
                      style: { cursor: "pointer" },
                      onClick: () =>
                        navigate(
                          `/contracts/${contract.id}/milestones/${m.sequence}/decision`,
                        ),
                    })}
                  />
                ),
              },
              {
                key: "participants",
                label: t("contractList.modal.participants"),
                children: data.members.map((person) => (
                  <div
                    key={person.userId}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      gap: 8,
                      padding: "8px 0",
                      borderTop: "1px solid var(--border-divider)",
                    }}
                  >
                    <span>
                      <Typography.Text strong>{person.userId}</Typography.Text>{" "}
                      <Typography.Text type="secondary">
                        {person.party === "BUYER" ? buyerName : supplierName}
                      </Typography.Text>
                    </span>
                    <Space size={4} wrap>
                      <Tag style={{ margin: 0 }}>
                        {person.role && person.party === "BUYER"
                          ? td(`approvalRole.${person.role}`, {
                              defaultValue: td(`side.${person.party}`),
                            })
                          : td(`side.${person.party}`)}
                      </Tag>
                      {data.signers
                        .map((signer, index) => ({ signer, stepNo: index + 1 }))
                        .filter(({ signer }) => signer.userId === person.userId)
                        .map(({ stepNo }) => (
                          <Tag
                            key={stepNo}
                            color="purple"
                            style={{ margin: 0 }}
                          >
                            {t("draft.members.signerOrder", { order: stepNo })}
                          </Tag>
                        ))}
                    </Space>
                  </div>
                )),
              },
              {
                key: "events",
                label: t("contractList.modal.events", {
                  count: events.length,
                }),
                children: (
                  <Table<EventRow>
                    size="small"
                    rowKey="id"
                    dataSource={[...events].reverse()}
                    columns={eventColumns}
                    pagination={{ pageSize: 8, hideOnSinglePage: true }}
                    scroll={{ x: "max-content" }}
                    locale={{
                      emptyText: t("contractList.modal.noExecutionHint"),
                    }}
                  />
                ),
              },
            ]}
          />
        )}
      </ExpandableModal>
      <ConfirmModal
        open={confirmCancel}
        danger
        title={t("contractList.modal.cancelSigning")}
        content={t("contractList.modal.cancelBody", { code: id })}
        confirmText={t("contractList.modal.cancelSigning")}
        cancelText={t("contractList.modal.discard")}
        loading={false}
        onConfirm={() => setConfirmCancel(false)}
        onCancel={() => setConfirmCancel(false)}
      />
    </>
  );
}

import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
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
  Typography,
} from "antd";
import {
  ArrowRightOutlined,
  FormOutlined,
  SafetyCertificateOutlined,
} from "@ant-design/icons";
import { usePermission } from "@/shared/auth/Can";
import { useCurrentUser } from "@/shared/auth/session";
import { formatDecimalString } from "@/shared/lib/format";
import { OriginTag } from "@/shared/ui/DomainTags";
import { ExpandableModal } from "@/shared/ui/ExpandableModal";
import { Money } from "@/shared/ui/Money";
import { PageState } from "@/shared/ui/PageState";
import { getContract } from "../api";
import { useOrganizationNames } from "../hooks/useOrganizationNames";
import { formatDay } from "../lib/dates";
import { isEditableDraft, partyOf } from "../lib/states";
import type { ContractSummary, Milestone } from "../types";

/**
 * Quick view of a contract in a modal that can fill the screen (ported from CodeCash
 * `ContractModal`): terms, milestones and people. The payment figures (eligible, held, paid) come
 * from execution (TV4) once the contract runs; until then the bar and tags say there is no data.
 * Contracts are workflow records: a draft continues in drafting, everything else opens its page.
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
  const navigate = useNavigate();
  const user = useCurrentUser();
  const canDraft = usePermission("contracts:draft-write");
  const id = contract?.id ?? "";
  const detail = useQuery({
    queryKey: ["contract", id],
    queryFn: () => getContract(id),
    enabled: !!contract,
  });
  const data = detail.data;
  const canCompleteDraft =
    !!contract &&
    canDraft &&
    partyOf(user.organizationId, contract) === "BUYER" &&
    isEditableDraft(contract.state);
  const nameOf = useOrganizationNames();
  const name = (stored: string | null | undefined, code: string) =>
    stored ?? nameOf(code);

  const milestoneColumns = [
    {
      key: "sequence",
      title: t("contractList.modal.milestone"),
      render: (_: unknown, m: Milestone) => (
        <>
          <b>{t("digitize.milestoneCode", { no: m.sequence })}</b>{" "}
          {td(`milestoneType.${m.type}`, { defaultValue: m.name })}
        </>
      ),
    },
    {
      key: "due",
      title: t("contractList.modal.due"),
      render: (_: unknown, m: Milestone) => formatDay(m.dueDate),
    },
    {
      key: "value",
      title: t("contractList.table.columns.value"),
      align: "right" as const,
      render: (_: unknown, m: Milestone) => (
        <span style={{ whiteSpace: "nowrap" }}>
          <Money value={m.plannedVnd} context="full" /> (
          {formatDecimalString(m.paymentPercent)}%)
        </span>
      ),
    },
    {
      key: "paid",
      title: t("contractList.modal.paid"),
      // Decided by execution and decision once the contract runs.
      render: () => (
        <Typography.Text type="secondary">
          {t("contractList.modal.noExecution")}
        </Typography.Text>
      ),
    },
  ];

  return (
    <ExpandableModal
      open={!!contract}
      onClose={onClose}
      title={
        contract ? (
          <Space wrap size={8}>
            <span>
              {contract.code} · {contract.title}
            </span>
            {statusTag(contract)}
            <OriginTag origin="APP" />
          </Space>
        ) : null
      }
      footer={
        contract ? (
          <Space wrap style={{ justifyContent: "flex-end", width: "100%" }}>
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
                onClick={() =>
                  navigate(`/verify/${encodeURIComponent(contract.id)}`)
                }
              >
                {t("contractList.actions.verify")}
              </Button>
            ) : null}
            <Button
              type={canCompleteDraft ? "default" : "primary"}
              icon={<ArrowRightOutlined />}
              iconPlacement="end"
              onClick={() =>
                navigate(`/contracts/${encodeURIComponent(contract.id)}`)
              }
              data-testid="modal-open-page"
            >
              {t("contractList.modal.openPage")}
            </Button>
          </Space>
        ) : null
      }
    >
      {detail.isPending ? (
        <PageState kind="loading" />
      ) : detail.isError || !data || !contract ? (
        <PageState kind="error" onRetry={() => void detail.refetch()} />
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
                        children: name(data.buyerName, data.organizationId),
                      },
                      {
                        key: "supplier",
                        label: t("contractList.table.columns.supplier"),
                        children: name(data.supplierName, data.supplierId),
                      },
                      {
                        key: "kind",
                        label: t("contractList.filters.typeLabel"),
                        children: td(`contractType.${data.type}`),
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
                          <Money value={data.valueVnd} context="full" />
                        ),
                      },
                      {
                        key: "term",
                        label: t("contractList.modal.term"),
                        children: `${formatDay(data.startDate)} – ${formatDay(data.endDate)}`,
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
                                rate: formatDecimalString(
                                  data.latePaymentRatePct ?? "0",
                                ),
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
                />
              ),
            },
            {
              key: "participants",
              label: t("contractList.modal.participants"),
              children: data.members.map((member) => (
                <div
                  key={member.userId}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 8,
                    padding: "8px 0",
                    borderTop: "1px solid var(--border-divider)",
                  }}
                >
                  <span>
                    <Typography.Text strong>{member.userId}</Typography.Text>{" "}
                    <Typography.Text type="secondary">
                      {member.party === "BUYER"
                        ? name(data.buyerName, data.organizationId)
                        : name(data.supplierName, data.supplierId)}
                    </Typography.Text>
                  </span>
                  <Space size={4} wrap>
                    <Tag style={{ margin: 0 }}>
                      {td(`side.${member.party}`)}
                    </Tag>
                    {data.signers
                      .map((signer, index) => ({ signer, index }))
                      .filter(({ signer }) => signer.userId === member.userId)
                      .map(({ index }) => (
                        <Tag key={index} color="purple" style={{ margin: 0 }}>
                          {t("draft.members.signerOrder", { order: index + 1 })}
                        </Tag>
                      ))}
                  </Space>
                </div>
              )),
            },
          ]}
        />
      )}
    </ExpandableModal>
  );
}

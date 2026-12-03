import { demoContractTitle } from "../lib/demo-contract-title";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  App,
  Button,
  Col,
  Flex,
  Row,
  Space,
  Tabs,
  Typography,
} from "antd";
import {
  AuditOutlined,
  EditOutlined,
  HighlightOutlined,
  OrderedListOutlined,
} from "@ant-design/icons";
import { PageContainer } from "@scw/ui";
import { usePermission, withPermission } from "@/shared/auth/Can";
import { useCurrentUser } from "@/shared/auth/session";
import { AppPage } from "@/shared/layout/AppPage";
import { formatDate } from "@/shared/lib/format";
import { PageState } from "@/shared/ui/PageState";
import { ToneTag } from "@/shared/ui/ToneTag";
import { getContract, transitionContract } from "../api";
import { AgreementStrip } from "../components/AgreementStrip";
import { CommentThread } from "../components/CommentThread";
import { ContractPeople } from "../components/ContractPeople";
import { ContractPreview } from "../components/ContractPreview";
import { MilestoneTimeline, ReviewSummary } from "../components/ReviewOverview";
import { useOrganizationNames } from "../hooks/useOrganizationNames";
import { ReviewActions } from "../components/ReviewActions";
import { problemOf } from "../lib/draftForm";
import { useErrorText } from "../lib/errorText";
import { canComment, reviewActions } from "../lib/review";
import { STATE_TONE, isEditableDraft, partyOf } from "../lib/states";
import type { Contract, ReviewAction } from "../types";

type Problem = ReturnType<typeof problemOf>;
/** A step refused because the contract moved on: the screen reloads it. */
const STALE = new Set([
  "VERSION_CONFLICT",
  "CONFIRMATION_RESET",
  "INVALID_TRANSITION",
]);

/**
 * The review of one contract (`contracts:read`, members only, BR-A01): the terms read-only, both
 * parties' confirmations, the steps the caller may take (BR-A02) and the thread. Every step sends
 * the version shown, so a member never confirms terms they did not see (BR-A08).
 */
function ContractReviewPage() {
  const { t } = useTranslation("contracts");
  const { message } = App.useApp();
  const errorText = useErrorText();
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const user = useCurrentUser();
  const canDraft = usePermission("contracts:draft-write");
  const canDigitize = usePermission("contracts:digitize");
  const canSignSlots = usePermission("contracts:signature-slots");
  const canVerifySigning = usePermission("signing:verify");
  const queryClient = useQueryClient();
  const nameOf = useOrganizationNames();
  const [problem, setProblem] = useState<Problem>();
  const key = ["contract", id];
  const contract = useQuery({ queryKey: key, queryFn: () => getContract(id) });

  const step = useMutation({
    mutationFn: ({
      action,
      version,
      reason,
    }: {
      action: ReviewAction;
      version: number;
      reason?: string;
    }) => transitionContract(id, version, action, reason),
    onMutate: () => setProblem(undefined),
    onSuccess: (saved: Contract, { action }) => {
      queryClient.setQueryData(key, saved);
      void queryClient.invalidateQueries({ queryKey: ["contracts"] });
      void message.success(t(`review.done.${action}`));
    },
    onError: (error) => {
      const found = problemOf(error);
      setProblem(found);
      if (STALE.has(found.code))
        void queryClient.invalidateQueries({ queryKey: key });
    },
  });

  const data = contract.data;
  // The names stored with the contract first; the lookup for older contracts without them.
  const buyer = data ? (data.buyerName ?? nameOf(data.organizationId)) : "";
  const supplierLabel = data
    ? (data.supplierName ?? nameOf(data.supplierId))
    : "";
  const party = data ? partyOf(user.organizationId, data) : null;
  const actions = data ? reviewActions(data, party, canDraft) : [];
  const editable =
    !!data && party === "BUYER" && canDraft && isEditableDraft(data.state);
  const codes = [...new Set((problem?.issues ?? []).map((item) => item.code))];

  return (
    <AppPage
      active="contracts"
      breadcrumb={[
        { label: t("breadcrumb.contracts"), to: "/contracts" },
        { label: data?.code ?? t("breadcrumb.review") },
      ]}
    >
      <PageContainer>
        {/* A failed reload keeps the page shown; only a first load that failed replaces it. */}
        {contract.isError && !contract.data ? (
          // BR-A01: a contract the caller may not see is not found, never "forbidden".
          problemOf(contract.error).code === "RECORD_NOT_FOUND" ? (
            <PageState kind="empty" title={t("review.notFound")} />
          ) : (
            <PageState kind="error" onRetry={() => void contract.refetch()} />
          )
        ) : !data ? (
          <PageState kind="loading" />
        ) : (
          <Space orientation="vertical" size={20} style={{ width: "100%" }}>
            <Flex justify="space-between" align="flex-start" gap={16} wrap>
              <Space orientation="vertical" size={4}>
                <Space size={12} wrap>
                  <Typography.Title level={4} style={{ margin: 0 }}>
                    {data.code} · {demoContractTitle(data.title, data.id)}
                  </Typography.Title>
                  <ToneTag tone={STATE_TONE[data.state]}>
                    {t(`status.${data.state}`)}
                  </ToneTag>
                </Space>
                <Typography.Text type="secondary">
                  {t("review.parties", {
                    buyer,
                    supplier: supplierLabel,
                  })}
                </Typography.Text>
              </Space>
              <Space wrap>
                {editable ? (
                  <Button
                    icon={<EditOutlined />}
                    onClick={() =>
                      navigate(
                        `/contracts/new?draft=${encodeURIComponent(data.id)}&step=0`,
                      )
                    }
                    data-testid="review-edit"
                  >
                    {t("review.actions.edit")}
                  </Button>
                ) : null}
                {party === "BUYER" && canDigitize ? (
                  <Button
                    icon={<OrderedListOutlined />}
                    onClick={() =>
                      navigate(
                        `/contracts/${encodeURIComponent(data.id)}/digitize`,
                      )
                    }
                    data-testid="review-digitize"
                  >
                    {t("digitize.open")}
                  </Button>
                ) : null}
                {party === "BUYER" &&
                canSignSlots &&
                data.state === "AGREED" ? (
                  <Button
                    icon={<HighlightOutlined />}
                    onClick={() =>
                      navigate(
                        `/contracts/${encodeURIComponent(data.id)}/sign-positions`,
                      )
                    }
                    data-testid="review-sign-positions"
                  >
                    {t("review.actions.signPositions")}
                  </Button>
                ) : null}
                {(data.state === "AGREED" || data.state === "SIGNING") &&
                canVerifySigning ? (
                  <Button
                    type="primary"
                    icon={<HighlightOutlined />}
                    onClick={() =>
                      navigate(
                        `/contracts/${encodeURIComponent(data.id)}/signing`,
                      )
                    }
                    data-testid="review-signing"
                  >
                    {t("list.actions.signNow")}
                  </Button>
                ) : null}
                {data.state === "ACTIVE" && canVerifySigning ? (
                  <Button
                    icon={<AuditOutlined />}
                    onClick={() =>
                      navigate(`/verify/${encodeURIComponent(data.id)}`)
                    }
                    data-testid="review-verify"
                  >
                    {t("list.actions.verify")}
                  </Button>
                ) : null}
                <ReviewActions
                  actions={actions}
                  version={data.version}
                  busy={step.isPending ? step.variables?.action : undefined}
                  onAct={(action, version, reason) =>
                    step.mutateAsync({ action, version, reason })
                  }
                />
              </Space>
            </Flex>

            {problem ? (
              <Alert
                type="error"
                showIcon
                data-testid="review-error"
                title={
                  codes.length && step.variables?.action === "SUBMIT_REVIEW"
                    ? t("review.notReady")
                    : problem.code === "VERSION_CONFLICT"
                      ? t("review.conflict")
                      : errorText(problem.code)
                }
                description={
                  codes.length ? (
                    <ul style={{ margin: 0, paddingInlineStart: 18 }}>
                      {codes.map((code) => (
                        <li key={code}>{errorText(code)}</li>
                      ))}
                    </ul>
                  ) : undefined
                }
              />
            ) : null}
            {data.state === "CHANGES_REQUESTED" && data.changeRequest ? (
              <Alert
                type="warning"
                showIcon
                data-testid="change-request"
                title={t("review.changeRequest", {
                  date: formatDate(data.changeRequest.requestedAt),
                  reason: data.changeRequest.reason,
                })}
              />
            ) : null}
            {data.state === "CANCELLED" ? (
              <Alert
                type="error"
                showIcon
                title={
                  data.cancelReason
                    ? t("review.cancelledBecause", {
                        reason: data.cancelReason,
                      })
                    : t("review.cancelled")
                }
              />
            ) : (
              <AgreementStrip contract={data} />
            )}

            <Tabs
              defaultActiveKey="overview"
              items={[
                {
                  key: "overview",
                  label: t("review.tabs.overview"),
                  children: (
                    // The terms and the milestones on the left, the thread beside them.
                    <Row gutter={[24, 24]}>
                      <Col xs={24} xl={15}>
                        <Space
                          orientation="vertical"
                          size={20}
                          style={{ width: "100%" }}
                        >
                          <ReviewSummary contract={data} />
                          <MilestoneTimeline contract={data} />
                        </Space>
                      </Col>
                      <Col xs={24} xl={9}>
                        <CommentThread
                          contractId={data.id}
                          member={!!party}
                          open={canComment(data.state)}
                          userId={user.id}
                          onLocked={() =>
                            void queryClient.invalidateQueries({
                              queryKey: key,
                            })
                          }
                        />
                      </Col>
                    </Row>
                  ),
                },
                {
                  key: "document",
                  label: t("review.tabs.document"),
                  children: (
                    <div style={{ maxWidth: 820 }}>
                      <ContractPreview
                        terms={{
                          code: data.code,
                          title: data.title,
                          type: data.type,
                          buyer,
                          supplier: supplierLabel,
                          valueVnd: data.valueVnd,
                          startDate: data.startDate,
                          endDate: data.endDate,
                          graceDays: data.graceDays,
                          penaltyRatePct: data.penaltyRatePct,
                          maxPenaltyPct: data.maxPenaltyPct,
                          paymentTermDays: data.paymentTermDays,
                          latePaymentRatePct: data.latePaymentRatePct,
                        }}
                      />
                    </div>
                  ),
                },
                {
                  key: "people",
                  label: t("review.tabs.people"),
                  children: <ContractPeople contract={data} />,
                },
              ]}
            />
          </Space>
        )}
      </PageContainer>
    </AppPage>
  );
}

export default withPermission(ContractReviewPage, "contracts:read");

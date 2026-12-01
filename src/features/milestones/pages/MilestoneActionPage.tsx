import { useState } from "react";
import {
  Alert,
  Button,
  Card,
  Form,
  Input,
  Select,
  Space,
  Tag,
  Typography,
} from "antd";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@scw/api-client";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";
import { withPermission } from "@/shared/auth/Can";
import { AppPage } from "@/shared/layout/AppPage";
import { formatDecimalString } from "@/shared/lib/format";
import { PageState } from "@/shared/ui/PageState";
import {
  approveMilestone,
  getMilestone,
  openDispute,
  rejectMilestone,
  submitEvidence,
  type EvidenceInput,
  type Milestone,
  type PendingItem,
} from "../api";

interface EvidenceFormValue {
  eventType: string;
  fileName: string;
  sha256: string;
  symbol?: string;
  number?: string;
  issueDate?: string;
  netVnd?: string;
  vatVnd?: string;
  amountVnd?: string;
}

export const evidenceOptions = (milestone?: Milestone) =>
  Array.from(
    new Set(
      (milestone?.pending ?? [])
        .filter((item) => item.kind === "EVIDENCE" && item.state === "BLOCKING")
        .map((item) => item.subject)
        .filter((subject): subject is string => !!subject),
    ),
  );

function MilestoneActionPage() {
  const { t } = useTranslation("execution");
  const { milestoneId = "" } = useParams();
  const queryClient = useQueryClient();
  const [feedback, setFeedback] = useState<
    { type: "success" | "error"; text: string } | undefined
  >();
  const result = useQuery({
    queryKey: ["execution-milestone", milestoneId],
    queryFn: ({ signal }) => getMilestone(milestoneId, signal),
  });
  const milestone = result.data;
  const [note, setNote] = useState("");

  const refresh = async () => {
    await queryClient.invalidateQueries({
      queryKey: ["execution-milestone", milestoneId],
    });
  };
  const errorText = (error: unknown) =>
    error instanceof ApiError
      ? t(`errors.${error.code}`, { defaultValue: error.message })
      : t("actionUnexpectedError");
  const fail = (error: unknown) => {
    setFeedback({ type: "error", text: errorText(error) });
  };
  const submit = useMutation({
    mutationFn: (values: EvidenceFormValue) => {
      const input: EvidenceInput = {
        eventType: values.eventType,
        fileName: values.fileName,
        sha256: values.sha256,
      };
      if (values.eventType === "INVOICE") {
        input.invoice = {
          symbol: values.symbol ?? "",
          number: values.number ?? "",
          issueDate: values.issueDate ?? "",
          sellerTaxCode: "TV4-DEMO",
          buyerTaxCode: "TV4-BUYER",
          netVnd: values.netVnd ?? "0",
          vatRatePct: "10",
          vatVnd: values.vatVnd ?? "0",
          amountVnd: values.amountVnd ?? milestone?.plannedVnd ?? "0",
        };
      }
      return submitEvidence(milestoneId, input);
    },
    onSuccess: refresh,
    onError: async (error) => {
      if (error instanceof ApiError && error.code === "DUPLICATE_EVIDENCE") {
        await refresh();
      }
    },
  });
  const approve = useMutation({
    mutationFn: () => approveMilestone(milestoneId, note),
    onSuccess: async () => {
      setFeedback({ type: "success", text: t("actionApproved") });
      await refresh();
    },
    onError: fail,
  });
  const reject = useMutation({
    mutationFn: () => rejectMilestone(milestoneId, note),
    onSuccess: async () => {
      setFeedback({ type: "success", text: t("actionRejected") });
      await refresh();
    },
    onError: fail,
  });
  const dispute = useMutation({
    mutationFn: () => openDispute(milestoneId, note),
    onSuccess: async () => {
      setFeedback({ type: "success", text: t("disputeOpened") });
      await refresh();
    },
    onError: fail,
  });

  const blocking = (kind: string) =>
    (milestone?.pending ?? []).filter(
      (item) => item.kind === kind && item.state === "BLOCKING",
    );
  const evidenceItems = evidenceOptions(milestone);
  const invoiceMoneyRules = [
    { required: true },
    { pattern: /^(?:0|[1-9]\d*)$/, message: t("invoiceMoneyFormat") },
  ];

  return (
    <AppPage
      active="executionTasks"
      breadcrumb={[
        { label: t("tasks"), to: "/tasks" },
        {
          label: milestone
            ? `${milestone.sequence}. ${milestone.name}`
            : t("actionWorkspace"),
        },
      ]}
    >
      {result.isPending && <PageState kind="loading" />}
      {result.isError && (
        <PageState kind="error" onRetry={() => void result.refetch()} />
      )}
      {milestone && (
        <Space orientation="vertical" size="middle" style={{ width: "100%" }}>
          {feedback && (
            <Alert type={feedback.type} showIcon title={feedback.text} />
          )}
          <Card>
            <Space wrap>
              <Tag>{milestone.status}</Tag>
              <Typography.Text>
                {t("value")}: {formatDecimalString(milestone.plannedVnd)}
              </Typography.Text>
            </Space>
          </Card>
          <Card title={t("blocking")}>
            {milestone.pending.length ? (
              <Space wrap>
                {milestone.pending.map((item: PendingItem) => (
                  <Tag
                    key={item.key}
                    color={item.state === "BLOCKING" ? "warning" : "default"}
                  >
                    {t(`condition.${item.subject ?? item.kind}`, {
                      defaultValue: item.subject ?? item.kind,
                    })}
                  </Tag>
                ))}
              </Space>
            ) : (
              <Typography.Text type="secondary">
                {t("nothingBlocking")}
              </Typography.Text>
            )}
          </Card>
          <Card title={t("submitEvidence")}>
            {evidenceItems.length ? (
              <Form<EvidenceFormValue>
                key={[milestone.id, ...evidenceItems].join("|")}
                layout="vertical"
                initialValues={{ eventType: evidenceItems[0] }}
                onFinish={(values) => submit.mutate(values)}
              >
                <Form.Item
                  name="eventType"
                  label={t("evidenceType")}
                  rules={[{ required: true }]}
                >
                  <Select
                    options={evidenceItems.map((value) => ({
                      value,
                      label: t(`condition.${value}`, { defaultValue: value }),
                    }))}
                  />
                </Form.Item>
                <Form.Item
                  name="fileName"
                  label={t("fileName")}
                  rules={[{ required: true }]}
                >
                  <Input />
                </Form.Item>
                <Form.Item
                  name="sha256"
                  label={t("sha256")}
                  rules={[
                    { required: true },
                    { pattern: /^[a-f0-9]{64}$/, message: t("sha256Hint") },
                  ]}
                >
                  <Input />
                </Form.Item>
                <Form.Item noStyle dependencies={["eventType"]}>
                  {({ getFieldValue }) =>
                    getFieldValue("eventType") === "INVOICE" ? (
                      <>
                        <Form.Item
                          name="symbol"
                          label={t("invoiceSymbol")}
                          rules={[{ required: true }]}
                        >
                          <Input />
                        </Form.Item>
                        <Form.Item
                          name="number"
                          label={t("invoiceNumber")}
                          rules={[{ required: true }]}
                        >
                          <Input />
                        </Form.Item>
                        <Form.Item
                          name="issueDate"
                          label={t("issueDate")}
                          initialValue="2026-10-12"
                          rules={[{ required: true }]}
                        >
                          <Input type="date" />
                        </Form.Item>
                        <Form.Item
                          name="netVnd"
                          label={t("netVnd")}
                          rules={invoiceMoneyRules}
                        >
                          <Input inputMode="numeric" />
                        </Form.Item>
                        <Form.Item
                          name="vatVnd"
                          label={t("vatVnd")}
                          rules={invoiceMoneyRules}
                        >
                          <Input inputMode="numeric" />
                        </Form.Item>
                        <Form.Item
                          name="amountVnd"
                          label={t("amountVnd")}
                          initialValue={milestone.plannedVnd}
                          extra={t("invoiceAmountHint")}
                          rules={invoiceMoneyRules}
                        >
                          <Input inputMode="numeric" />
                        </Form.Item>
                      </>
                    ) : null
                  }
                </Form.Item>
                <Button
                  type="primary"
                  htmlType="submit"
                  loading={submit.isPending}
                >
                  {t("submitEvidence")}
                </Button>
                {(submit.isSuccess || submit.isError) && (
                  <Alert
                    style={{ marginTop: 12 }}
                    type={submit.isError ? "error" : "success"}
                    showIcon
                    title={
                      submit.isError
                        ? errorText(submit.error)
                        : t("actionSubmitted")
                    }
                  />
                )}
              </Form>
            ) : (
              <Alert type="success" showIcon title={t("evidenceComplete")} />
            )}
          </Card>
          <Card title={t("decisionAndDispute")}>
            <Form layout="vertical">
              <Form.Item name="note" label={t("note")}>
                <Input.TextArea
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  rows={3}
                />
              </Form.Item>
              <Space wrap>
                {blocking("APPROVAL").length > 0 && (
                  <Button
                    type="primary"
                    loading={approve.isPending}
                    onClick={() => approve.mutate()}
                  >
                    {t("approve")}
                  </Button>
                )}
                <Button
                  danger
                  loading={reject.isPending}
                  onClick={() => reject.mutate()}
                  disabled={!note.trim()}
                >
                  {t("reject")}
                </Button>
                <Button
                  loading={dispute.isPending}
                  onClick={() => dispute.mutate()}
                  disabled={!note.trim()}
                >
                  {t("openDispute")}
                </Button>
              </Space>
            </Form>
          </Card>
        </Space>
      )}
    </AppPage>
  );
}

export default withPermission(MilestoneActionPage, "contracts:read");

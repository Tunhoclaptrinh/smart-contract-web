import "../registerLocales";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  App,
  Button,
  Card,
  Form,
  Select,
  Space,
  Typography,
} from "antd";
import { DeleteOutlined, PlusOutlined } from "@ant-design/icons";
import { PageContainer } from "@scw/ui";
import { usePermission, withPermission } from "@/shared/auth/Can";
import { AppPage } from "@/shared/layout/AppPage";
import { MoneyInput } from "@/shared/ui/MoneyInput";
import { PageState } from "@/shared/ui/PageState";
import {
  getApprovalTiers,
  resetApprovalTiers,
  setApprovalTiers,
  type ApprovalTiers,
} from "../api";
import { CompanySettingBar } from "../components/CompanySettingBar";
import { HistoryDrawer, type HistoryTarget } from "../components/HistoryDrawer";
import { problemOf, type ApprovalTier } from "../lib/draftForm";
import { useErrorText } from "../lib/errorText";
import type { ApprovalPolicy } from "../types";
import styles from "./ApprovalTiersPage.module.css";

const POLICIES: ApprovalPolicy[] = [
  "AUTO_IF_ALL_CONDITIONS",
  "SINGLE_BUYER_APPROVAL",
  "DUAL_APPROVAL",
  "FINANCE_PLUS_OWNER",
];
const MAX_TIERS = 6;

/**
 * Approval tiers by contract value (TV2, contract service `/templates/approval-tiers`): which
 * approval policies a contract above each amount may choose, as companies set approval by amount
 * (SAP, Coupa). Each company administrator sets its own (until then the platform's apply), the
 * system administrator the platform's; drafting reads them and the service
 * refuses a policy the value's tier leaves out. New in the BTL: CodeCash let any value choose any
 * policy, so there is no old screen to port.
 */
function ApprovalTiersPage() {
  const { t } = useTranslation("contracts");
  const { t: tp } = useTranslation("platform");
  const { t: td } = useTranslation("domain");
  const { message } = App.useApp();
  const errorText = useErrorText();
  const queryClient = useQueryClient();
  const canEdit = usePermission("contract-templates:update");
  const [form] = Form.useForm<{ tiers: ApprovalTier[] }>();
  const [history, setHistory] = useState<HistoryTarget>();

  const tiers = useQuery({
    queryKey: ["approval-tiers"],
    queryFn: getApprovalTiers,
  });
  useEffect(() => {
    if (tiers.data) form.setFieldsValue({ tiers: tiers.data.tiers });
  }, [tiers.data, form]);

  const stored = (saved: ApprovalTiers) => {
    queryClient.setQueryData(["approval-tiers"], saved);
    void queryClient.invalidateQueries({ queryKey: ["catalog-history"] });
  };
  const failed = (error: unknown) => {
    const problem = problemOf(error);
    message.error(errorText(problem.issues[0]?.code ?? problem.code));
  };
  const save = useMutation({
    // The first tier is every contract: its amount is 0 whatever the form holds.
    mutationFn: (rows: ApprovalTier[]) =>
      setApprovalTiers(
        rows.map((tier, index) => ({
          aboveVnd: index === 0 ? "0" : tier.aboveVnd,
          policies: tier.policies,
        })),
        tiers.data!.version,
      ),
    onSuccess: (saved) => {
      stored(saved);
      message.success(t("approvalTiers.saved"));
    },
    onError: (error) => failed(error),
  });
  const reset = useMutation({
    mutationFn: resetApprovalTiers,
    onSuccess: (saved) => {
      stored(saved);
      message.success(t("companySetting.resetDone"));
    },
    onError: (error) => failed(error),
  });

  return (
    <AppPage
      active="platform"
      breadcrumb={[
        { label: tp("title"), to: "/platform/organizations" },
        { label: t("approvalTiers.title") },
      ]}
    >
      <PageContainer>
        {tiers.isError ? (
          <PageState kind="error" onRetry={() => void tiers.refetch()} />
        ) : (
          <>
            <Alert
              type="info"
              showIcon
              title={t("approvalTiers.intro")}
              style={{ marginBottom: 12 }}
            />
            <Card
              loading={tiers.isPending}
              title={
                tiers.data ? (
                  <CompanySettingBar
                    id={tiers.data.id}
                    inherited={tiers.data.inherited}
                    canEdit={canEdit}
                    resetting={reset.isPending}
                    onReset={() => reset.mutate()}
                    onHistory={() =>
                      setHistory({
                        kind: "approval-tiers",
                        id: tiers.data.id,
                        name: t("approvalTiers.historyName"),
                      })
                    }
                  />
                ) : null
              }
            >
              <Form
                form={form}
                layout="vertical"
                disabled={!canEdit || save.isPending}
                onFinish={() => save.mutate(form.getFieldValue("tiers"))}
                data-testid="approval-tiers"
              >
                <Form.List name="tiers">
                  {(fields, { add, remove }) => (
                    <>
                      {fields.map((field, index) => (
                        <div
                          key={field.key}
                          className={styles.tier}
                          data-testid="approval-tier"
                        >
                          <Form.Item
                            label={t("approvalTiers.above")}
                            className={styles.amount}
                          >
                            {index === 0 ? (
                              <Typography.Text
                                className={styles.every}
                                data-testid="tier-every"
                              >
                                {t("approvalTiers.every")}
                              </Typography.Text>
                            ) : (
                              <Form.Item
                                name={[field.name, "aboveVnd"]}
                                noStyle
                                rules={[
                                  {
                                    required: true,
                                    message: t("errors.REQUIRED"),
                                  },
                                ]}
                              >
                                <MoneyInput
                                  data-testid="tier-amount"
                                  aria-label={t("approvalTiers.above")}
                                  disabled={!canEdit}
                                />
                              </Form.Item>
                            )}
                          </Form.Item>
                          <Form.Item
                            label={t("approvalTiers.policies")}
                            name={[field.name, "policies"]}
                            className={styles.policies}
                            rules={[
                              { required: true, message: t("errors.REQUIRED") },
                            ]}
                          >
                            <Select<ApprovalPolicy[]>
                              mode="multiple"
                              data-testid="tier-policies"
                              options={POLICIES.map((policy) => ({
                                value: policy,
                                label: td(`policy.${policy}`),
                              }))}
                            />
                          </Form.Item>
                          {index > 0 && canEdit && (
                            <Button
                              type="text"
                              danger
                              icon={<DeleteOutlined />}
                              aria-label={t("approvalTiers.remove")}
                              className={styles.remove}
                              onClick={() => remove(field.name)}
                            />
                          )}
                        </div>
                      ))}
                      {canEdit && fields.length < MAX_TIERS && (
                        <Button
                          type="dashed"
                          icon={<PlusOutlined />}
                          onClick={() =>
                            add({
                              aboveVnd: "",
                              policies: ["DUAL_APPROVAL", "FINANCE_PLUS_OWNER"],
                            })
                          }
                          data-testid="tier-add"
                        >
                          {t("approvalTiers.add")}
                        </Button>
                      )}
                    </>
                  )}
                </Form.List>
                <Space className={styles.actions}>
                  {canEdit && (
                    <Button
                      type="primary"
                      htmlType="submit"
                      loading={save.isPending}
                      data-testid="tiers-save"
                    >
                      {t("approvalTiers.save")}
                    </Button>
                  )}
                </Space>
              </Form>
            </Card>
          </>
        )}
      </PageContainer>
      <HistoryDrawer target={history} onClose={() => setHistory(undefined)} />
    </AppPage>
  );
}

// The company's settings are its administrators': drafters only read them while drafting.
export default withPermission(ApprovalTiersPage, "contract-templates:update");

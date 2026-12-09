import "../registerLocales";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation } from "@tanstack/react-query";
import { Alert, App, Button, Input, Modal, Space, Typography } from "antd";
import {
  CloseCircleOutlined,
  SafetyCertificateOutlined,
} from "@ant-design/icons";
import { useCurrentUser } from "@/shared/auth/session";
import { formatDateTime } from "@/shared/lib/format";
import { ToneTag } from "@/shared/ui/ToneTag";
import { reviewDeviation } from "../api";
import { useRereadOnConflict } from "../hooks/useRereadOnConflict";
import { problemOf } from "../lib/draftForm";
import { useErrorText } from "../lib/errorText";
import { positionText } from "../lib/standardText";
import type { TermWarning } from "../lib/standards";
import type { Contract } from "../types";

/** Who approves a deviation (the service checks again): legal, or the controller (SoD-1). */
const DEVIATION_APPROVERS: string[] = ["LEGAL_REVIEWER", "ADMIN_AUDITOR"];

/**
 * The terms of a contract that miss the buyer company's standard terms (the service's
 * `termWarnings`, sent to the buyer only), as Ironclad and Harvey flag clauses against a playbook:
 * each with its verdict, what the contract says, what the company wants and its guidance. Terms
 * beyond the fallback route to a legal reviewer, who approves them here before signing, or rejects
 * them with a reason the drafter reads.
 */
export function TermWarnings({
  contract,
  onChanged,
}: {
  contract: Pick<
    Contract,
    "id" | "version" | "termWarnings" | "deviationRequired" | "deviationReview"
  >;
  onChanged?: (saved: Contract) => void;
}) {
  const { t, i18n } = useTranslation("contracts");
  const { message } = App.useApp();
  const errorText = useErrorText();
  const user = useCurrentUser();
  // The decision being taken: the modal is open while set.
  const [asking, setAsking] = useState<"APPROVE" | "REJECT">();
  const [note, setNote] = useState("");
  const [missing, setMissing] = useState(false);
  const reread = useRereadOnConflict(["contract", contract.id]);
  const review = useMutation({
    mutationFn: (decision: "APPROVE" | "REJECT") =>
      reviewDeviation(contract.id, contract.version, decision, note),
    onSuccess: (saved, decision) => {
      setAsking(undefined);
      setNote("");
      message.success(
        t(decision === "APPROVE" ? "deviation.approved" : "deviation.rejected"),
      );
      onChanged?.(saved);
    },
    onError: (error) => {
      reread(error);
      message.error(errorText(problemOf(error).code));
    },
  });
  const decide = () => {
    if (asking === "REJECT" && !note.trim()) return setMissing(true);
    review.mutate(asking!);
  };
  const open = (decision: "APPROVE" | "REJECT") => {
    setMissing(false);
    setAsking(decision);
  };
  const warnings = contract.termWarnings;
  if (!warnings?.length) return null;
  const shown = (warning: TermWarning, value: string) =>
    positionText(t, i18n.language, warning.field, value);
  const latest = contract.deviationReview;
  const approval = latest?.decision === "APPROVED" ? latest : undefined;
  const rejection =
    latest?.decision === "REJECTED" && latest.current ? latest : undefined;
  const approved = !!approval?.current;
  const canReview = DEVIATION_APPROVERS.includes(user.role);
  const pending = !!contract.deviationRequired && !approved;
  return (
    <Alert
      type={pending ? "error" : "warning"}
      showIcon
      data-testid="term-warnings"
      title={t("termStandards.reviewTitle", { count: warnings.length })}
      description={
        <>
          <ul style={{ margin: 0, paddingInlineStart: 0, listStyle: "none" }}>
            {warnings.map((warning) => (
              <li
                key={warning.field}
                style={{ marginTop: 4 }}
                data-testid="term-warning"
              >
                <ToneTag
                  tone={
                    warning.verdict === "UNACCEPTABLE" ? "danger" : "warning"
                  }
                >
                  {t(`termStandards.verdict.${warning.verdict}`)}
                </ToneTag>
                {t("termStandards.reviewRow", {
                  name: t(`termStandards.fields.${warning.field}`),
                  actual: shown(warning, warning.actual),
                  standard: t(`termStandards.zone.${warning.op}.ok`, {
                    standard: shown(warning, warning.standard),
                  }),
                })}
                {warning.fallback
                  ? ` ${t("termStandards.reviewFallback", {
                      fallback: t(
                        `termStandards.zone.${warning.op}.okFallback`,
                        { fallback: shown(warning, warning.fallback) },
                      ),
                    })}`
                  : ""}
                {warning.note ? (
                  <Typography.Text
                    type="secondary"
                    style={{ display: "block", marginInlineStart: 4 }}
                  >
                    {warning.note}
                  </Typography.Text>
                ) : null}
              </li>
            ))}
          </ul>
          {contract.deviationRequired ? (
            <div style={{ marginTop: 12 }} data-testid="deviation-status">
              {approved ? (
                <Typography.Text type="success">
                  <SafetyCertificateOutlined />{" "}
                  {t("deviation.approvedBy", {
                    name: approval!.name,
                    at: formatDateTime(approval!.at),
                  })}
                  {approval!.note ? ` “${approval!.note}”` : ""}
                </Typography.Text>
              ) : (
                <>
                  {rejection ? (
                    <Typography.Text
                      type="danger"
                      style={{ display: "block", marginBottom: 8 }}
                      data-testid="deviation-rejected"
                    >
                      <CloseCircleOutlined />{" "}
                      {t("deviation.rejectedBy", {
                        name: rejection.name,
                        at: formatDateTime(rejection.at),
                        note: rejection.note ?? "",
                      })}
                    </Typography.Text>
                  ) : (
                    <Typography.Text strong>
                      {t(approval ? "deviation.stale" : "deviation.needed")}
                    </Typography.Text>
                  )}{" "}
                  {canReview ? (
                    <Space size={8} wrap>
                      <Button
                        size="small"
                        type="primary"
                        icon={<SafetyCertificateOutlined />}
                        onClick={() => open("APPROVE")}
                        data-testid="deviation-approve"
                      >
                        {t("deviation.approve")}
                      </Button>
                      {rejection ? null : (
                        <Button
                          size="small"
                          danger
                          icon={<CloseCircleOutlined />}
                          onClick={() => open("REJECT")}
                          data-testid="deviation-reject"
                        >
                          {t("deviation.reject")}
                        </Button>
                      )}
                    </Space>
                  ) : null}
                </>
              )}
            </div>
          ) : null}
          <Modal
            open={!!asking}
            title={t(
              asking === "REJECT"
                ? "deviation.rejectTitle"
                : "deviation.approveTitle",
            )}
            okText={t(
              asking === "REJECT" ? "deviation.reject" : "deviation.approve",
            )}
            okButtonProps={{ danger: asking === "REJECT" }}
            confirmLoading={review.isPending}
            onOk={decide}
            onCancel={() => setAsking(undefined)}
          >
            <Typography.Paragraph>
              {t(
                asking === "REJECT"
                  ? "deviation.rejectHint"
                  : "deviation.approveHint",
              )}
            </Typography.Paragraph>
            <Input.TextArea
              value={note}
              onChange={(event) => {
                setNote(event.target.value);
                setMissing(false);
              }}
              maxLength={500}
              autoSize={{ minRows: 2, maxRows: 5 }}
              status={missing ? "error" : undefined}
              placeholder={t(
                asking === "REJECT"
                  ? "deviation.reasonPlaceholder"
                  : "deviation.notePlaceholder",
              )}
              aria-label={t(
                asking === "REJECT" ? "deviation.reason" : "deviation.note",
              )}
              data-testid="deviation-note"
            />
            {missing ? (
              <Typography.Text type="danger" data-testid="deviation-missing">
                {t("deviation.reasonRequired")}
              </Typography.Text>
            ) : null}
          </Modal>
        </>
      }
    />
  );
}

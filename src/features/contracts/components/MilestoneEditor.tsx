import "../registerLocales";
import { useState } from "react";
import {
  Alert,
  App as AntApp,
  Button,
  Input,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Tooltip,
} from "antd";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { sumDecimalStrings } from "@/shared/lib/format";
import { putMilestones } from "../api";
import type { Digitization, DigitizedMilestone } from "../lib/digitize";
import { problemOf } from "../lib/draftForm";
import { useErrorText } from "../lib/errorText";
import { useEvidenceTypes } from "../hooks/useCatalog";
import { useRereadOnConflict } from "../hooks/useRereadOnConflict";
import type {
  Contract,
  EventType as BusinessEventType,
  MilestoneInput as MilestoneEdit,
} from "../types";

/** A share of the value: up to 100, at most two decimals. */
const SHARE = /^(?:100(?:\.0{1,2})?|\d{1,2}(?:\.\d{1,2})?)$/;
const toEdit = (m: DigitizedMilestone): MilestoneEdit => ({
  sequence: m.sequence,
  paymentPercent: m.paymentPercent,
  dueDate: m.dueDate ?? "",
  eventTypes: m.eventTypes,
  latePenalty: !!m.penalty,
  approval: (m.approvalRoles ?? []).length ? "CONTRACT" : "NONE",
});

/**
 * Corrects the digitised milestones to what the signed document says. The form only helps; the
 * API checks the same rules (shares add up to 100%, dates in order inside the period, 1 to 6
 * distinct documents) and keeps who changed what.
 *
 * BTL: saved with `PUT /contracts/{id}/milestones` at the version shown (BR-A03, BR-A04); the
 * contract service has no "reset to the workflow", so that button stays, disabled, with the reason.
 */
export function MilestoneEditor({
  contract,
  data,
  onDone,
}: {
  contract: Contract;
  data: Digitization;
  onDone: () => void;
}) {
  const { t } = useTranslation("contracts");
  const { t: td } = useTranslation("domain");
  const evidence = useEvidenceTypes();
  const errorText = useErrorText();
  const { message } = AntApp.useApp();
  const queryClient = useQueryClient();
  const reread = useRereadOnConflict(["contract", contract.id]);
  const [rows, setRows] = useState<MilestoneEdit[]>(() =>
    data.milestones.map(toEdit),
  );
  const approvalPossible = data.approvers.length > 0;
  // A share as the service reads it: "12,5" typed the Vietnamese way is sent as "12.5".
  const shareOf = (row: MilestoneEdit) =>
    row.paymentPercent.trim().replace(",", ".");
  // Only plain shares (0–100, two decimals at most) are added up; anything else blocks the save
  // instead of counting as 0 or being subtracted. The service checks the total again (422).
  const sharesOk = rows.every((row) => SHARE.test(shareOf(row)));
  const total = sumDecimalStrings(rows.map((row) => shareOf(row) || "0"));
  const totalOk = sharesOk && total === "100.00";
  const save = useMutation({
    mutationFn: (input: { milestones: MilestoneEdit[] }) =>
      putMilestones(contract.id, contract.version, input.milestones),
    onSuccess: async (saved) => {
      queryClient.setQueryData(["contract", contract.id], saved);
      await queryClient.invalidateQueries({ queryKey: ["contracts"] });
      message.success(t("digitize.edit.saved"));
      onDone();
    },
    onError: (error) => {
      reread(error);
      message.error(errorText(problemOf(error).code));
    },
  });
  const patch = (sequence: number, change: Partial<MilestoneEdit>) =>
    setRows((all) =>
      all.map((row) =>
        row.sequence === sequence ? { ...row, ...change } : row,
      ),
    );
  return (
    <Space orientation="vertical" size={12} style={{ width: "100%" }}>
      <Alert type="info" showIcon title={t("digitize.edit.notice")} />
      <Table<MilestoneEdit>
        rowKey="sequence"
        size="small"
        pagination={false}
        dataSource={rows}
        scroll={{ x: 900 }}
        data-testid="milestone-editor"
        columns={[
          {
            key: "milestone",
            title: t("digitize.result.columns.milestone"),
            render: (_, row) => (
              <>
                <b>
                  {t("digitize.result.milestoneCode", { no: row.sequence })}
                </b>{" "}
                {td(
                  `milestoneType.${
                    data.milestones.find((m) => m.sequence === row.sequence)
                      ?.type
                  }`,
                )}
              </>
            ),
          },
          {
            key: "percent",
            title: t("digitize.edit.percent"),
            width: 110,
            render: (_, row) => (
              <Input
                size="small"
                inputMode="decimal"
                suffix="%"
                value={row.paymentPercent}
                onChange={(event) =>
                  patch(row.sequence, { paymentPercent: event.target.value })
                }
                data-testid={`edit-percent-${row.sequence}`}
              />
            ),
          },
          {
            key: "due",
            title: t("digitize.result.columns.dueDate"),
            width: 160,
            render: (_, row) => (
              <Input
                size="small"
                type="date"
                value={row.dueDate ?? ""}
                onChange={(event) =>
                  patch(row.sequence, {
                    dueDate: event.target.value,
                  })
                }
                data-testid={`edit-due-${row.sequence}`}
              />
            ),
          },
          {
            key: "documents",
            title: t("digitize.result.columns.documents"),
            render: (_, row) => (
              <Select<BusinessEventType[]>
                mode="multiple"
                size="small"
                style={{ minWidth: 240, width: "100%" }}
                value={row.eventTypes}
                maxCount={6}
                status={row.eventTypes?.length ? undefined : "error"}
                options={evidence.options(undefined, row.eventTypes ?? [])}
                onChange={(eventTypes) => patch(row.sequence, { eventTypes })}
                data-testid={`edit-events-${row.sequence}`}
              />
            ),
          },
          {
            key: "penalty",
            title: t("digitize.result.columns.penalty"),
            width: 90,
            render: (_, row) => (
              <Switch
                size="small"
                checked={row.latePenalty}
                onChange={(latePenalty) => patch(row.sequence, { latePenalty })}
              />
            ),
          },
          ...(approvalPossible
            ? [
                {
                  key: "approval",
                  title: t("digitize.result.columns.approval"),
                  width: 170,
                  render: (_: unknown, row: MilestoneEdit) => (
                    <Select<MilestoneEdit["approval"]>
                      size="small"
                      style={{ width: "100%" }}
                      value={row.approval}
                      options={[
                        {
                          value: "CONTRACT",
                          label: t("digitize.edit.approval.CONTRACT"),
                        },
                        {
                          value: "NONE",
                          label: t("digitize.edit.approval.NONE"),
                        },
                      ]}
                      onChange={(approval) => patch(row.sequence, { approval })}
                    />
                  ),
                },
              ]
            : []),
        ]}
      />
      <Space
        size={8}
        wrap
        style={{ justifyContent: "space-between", width: "100%" }}
      >
        <Tag
          color={totalOk ? "success" : "error"}
          style={{ margin: 0 }}
          data-testid="edit-total"
        >
          {t("digitize.edit.total", { total })}
        </Tag>
        <Space size={8} wrap>
          {data.edited ? (
            <Tooltip title={t("digitize.edit.resetUnavailable")}>
              <Button disabled>{t("digitize.edit.reset")}</Button>
            </Tooltip>
          ) : null}
          <Button onClick={onDone}>{t("digitize.edit.cancel")}</Button>
          <Button
            type="primary"
            disabled={!totalOk || rows.some((row) => !row.eventTypes?.length)}
            loading={save.isPending}
            onClick={() =>
              save.mutate({
                milestones: rows.map((row) => ({
                  ...row,
                  paymentPercent: shareOf(row),
                })),
              })
            }
            data-testid="edit-save"
          >
            {t("digitize.edit.save")}
          </Button>
        </Space>
      </Space>
    </Space>
  );
}

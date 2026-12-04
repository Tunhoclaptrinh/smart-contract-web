import { UnavailablePanel } from "./UnavailablePanel";
import { useState } from "react";
import { Alert, App as AntApp, Button, Input, Space, Tag } from "antd";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  declineAcceptance,
  getAcceptance,
  refreshWorkflow,
  requestAcceptance,
  type AcceptanceWorkspace,
} from "../api";
import { useSession } from "@/shared/auth/session";
import { formatDate, formatDateTime } from "@/shared/lib/format";
import { useApiErrorMessage } from "../hooks/useApiErrorMessage";
import styles from "./MilestoneDecision.module.css";

const STATE_COLOR = {
  OPEN: "processing",
  CONFIRMED: "success",
  DECLINED: "error",
} as const;

/**
 * Acceptance requests of a milestone. The supplier asks the buyer to confirm; the buyer's documents
 * are then recorded at the time of the request, so the buyer's delay is not the supplier's lateness.
 * The buyer's contract officer may decline with a reason when the work is not ready.
 */
function AcceptancePanelAvailable({
  data,
  milestoneId,
  onChanged,
}: {
  data: AcceptanceWorkspace;
  milestoneId: string;
  onChanged: () => Promise<unknown>;
}) {
  const { t } = useTranslation("milestones");
  const { t: td } = useTranslation("domain");
  const { message } = AntApp.useApp();
  const [note, setNote] = useState("");
  const failed = useApiErrorMessage();
  const request = useMutation({
    mutationFn: () => requestAcceptance(milestoneId, note),
    onSuccess: async () => {
      message.success(t("acceptance.requested"));
      setNote("");
      await onChanged();
    },
    onError: failed,
  });
  const decline = useMutation({
    mutationFn: () => declineAcceptance(milestoneId, note),
    onSuccess: async () => {
      message.success(t("acceptance.declined"));
      setNote("");
      await onChanged();
    },
    onError: failed,
  });
  const { canRequest, canDecline } = data;
  if (!data.requests.length && !canRequest) return null;
  return (
    <section data-testid="acceptance-panel">
      <h3 className={styles.traceHeading}>{t("acceptance.title")}</h3>
      <Alert
        type="info"
        showIcon
        title={t("acceptance.explain")}
        style={{ marginBottom: 8 }}
      />
      {data.requests.map((item) => (
        <div
          key={item.id}
          style={{
            padding: "8px 0",
            borderTop: "1px solid var(--border-divider)",
          }}
        >
          <Space size={6} wrap>
            <Tag color={STATE_COLOR[item.state]}>
              {t(`acceptance.state.${item.state}`)}
            </Tag>
            <span>
              {item.eventTypes
                .map((type) => td(`eventType.${type}`))
                .join(", ")}
            </span>
          </Space>
          <div style={{ fontSize: 13 }}>
            {t("acceptance.requestedBy", {
              name: item.requestedBy.name,
              at: formatDateTime(item.requestedAt),
            })}
            {item.note ? ` · ${item.note}` : ""}
          </div>
          {item.state === "OPEN" ? (
            <div style={{ fontSize: 13 }}>
              {t("acceptance.respondBy", { date: formatDate(item.respondBy) })}
            </div>
          ) : null}
          {item.decidedBy ? (
            <div style={{ fontSize: 13 }}>
              {t(`acceptance.decidedBy.${item.state}`, {
                name: item.decidedBy.name,
                at: formatDateTime(item.decidedAt ?? ""),
              })}
              {item.decisionNote ? ` · ${item.decisionNote}` : ""}
            </div>
          ) : null}
        </div>
      ))}
      {canRequest || canDecline ? (
        <Space orientation="vertical" style={{ width: "100%", marginTop: 12 }}>
          <Input.TextArea
            rows={2}
            value={note}
            maxLength={2000}
            showCount
            placeholder={t(
              canRequest
                ? "acceptance.notePlaceholder"
                : "acceptance.declineReason",
            )}
            onChange={(event) => setNote(event.target.value)}
            data-testid="acceptance-note"
          />
          {canRequest ? (
            <Button
              type="primary"
              loading={request.isPending}
              onClick={() => request.mutate()}
              data-testid="acceptance-request"
            >
              {t("acceptance.request")}
            </Button>
          ) : (
            <Button
              danger
              disabled={!note.trim()}
              loading={decline.isPending}
              onClick={() => decline.mutate()}
              data-testid="acceptance-decline"
            >
              {t("acceptance.decline")}
            </Button>
          )}
        </Space>
      ) : null}
    </section>
  );
}

export function AcceptancePanel({
  milestoneId,
  verifying = false,
}: {
  milestoneId?: string;
  verifying?: boolean;
}) {
  const { user } = useSession();
  const queryClient = useQueryClient();
  const result = useQuery({
    queryKey: ["milestone-acceptance", user?.id, milestoneId, verifying],
    queryFn: ({ signal }) => getAcceptance(milestoneId!, signal),
    enabled: !!milestoneId,
    retry: false,
    refetchInterval: ({ state }) =>
      verifying || state.data?.requests.some(({ state }) => state === "OPEN")
        ? 2000
        : false,
  });
  if (result.data && milestoneId)
    return (
      <AcceptancePanelAvailable
        data={result.data}
        milestoneId={milestoneId}
        onChanged={() => refreshWorkflow(queryClient)}
      />
    );
  return !milestoneId || result.isError ? (
    <UnavailablePanel titleKey="acceptance.title" featureKey="acceptance" />
  ) : null;
}

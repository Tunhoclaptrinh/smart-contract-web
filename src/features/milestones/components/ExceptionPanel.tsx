import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { usePermission } from "@/shared/auth/Can";
import { PageState } from "@/shared/ui/PageState";
import { SideSection } from "@/shared/ui/SidePanel";
import { useState } from "react";
import {
  App as AntApp,
  Button,
  Input,
  Select,
  Space,
  Tag,
  Typography,
} from "antd";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  decideException,
  listExceptions,
  proposeException,
  refreshWorkflow,
  type ExceptionWorkspace,
} from "../api";
import { useCurrentUser } from "@/shared/auth/session";
import { formatDateTime } from "@/shared/lib/format";
import { DemoFillButton } from "@/shared/ui/DemoFillButton";
import { useApiErrorMessage } from "../hooks/useApiErrorMessage";

/**
 * BR-19: the contract owner proposes to void an unauthorised event; the controller of the same
 * organisation checks the proposal and approves or returns it, and never proposes (SoD-2).
 */
function ExceptionPanelAvailable({
  milestoneId,
  data,
}: {
  milestoneId: string;
  data: ExceptionWorkspace;
}) {
  const { t } = useTranslation("milestones");
  const { t: td } = useTranslation("domain");
  const { t: tc } = useTranslation("common");
  const { message } = AntApp.useApp();
  const user = useCurrentUser();
  const client = useQueryClient();
  const [eventId, setEventId] = useState<string>();
  const [reason, setReason] = useState("");
  const { requests, candidates, canPropose, canDecide } = data;
  const failed = useApiErrorMessage();
  const propose = useMutation({
    mutationFn: () =>
      proposeException(milestoneId, { eventId: eventId ?? "", reason }),
    onSuccess: async () => {
      message.success(t("decision.exceptions.proposed"));
      setReason("");
      setEventId(undefined);
      await refreshWorkflow(client);
    },
    onError: (error) => {
      failed(error);
    },
  });
  const decide = useMutation({
    mutationFn: (input: { id: string; approve: boolean }) =>
      decideException(input.id, { approve: input.approve }),
    onSuccess: async () => {
      message.success(t("restore.exceptionDecisionSaved"));
      await refreshWorkflow(client);
    },
    onError: (error) => {
      failed(error);
    },
  });
  return (
    <>
      {requests.length ? (
        requests.map((request) => (
          <div
            key={request.id}
            style={{
              padding: "8px 0",
              borderTop: "1px solid var(--border-divider)",
            }}
          >
            <Space size={6} wrap>
              <Tag
                color={
                  request.status === "APPROVED"
                    ? "success"
                    : request.status === "REJECTED"
                      ? "error"
                      : "processing"
                }
              >
                {t(`decision.exceptions.state.${request.status}`)}
              </Tag>
              <span>
                {t("decision.exceptions.voidEvent", { id: request.eventId })}
              </span>
            </Space>
            <div style={{ fontSize: 13 }}>
              {t("decision.exceptions.proposedBy", {
                name: request.proposedBy.name,
                at: formatDateTime(request.proposedAt),
              })}{" "}
              · {request.reason}
            </div>
            {request.decidedBy ? (
              <div style={{ fontSize: 13 }}>
                {t("decision.exceptions.decidedBy", {
                  name: request.decidedBy.name,
                  at: formatDateTime(request.decidedAt ?? ""),
                })}
                {request.decisionNote ? ` · ${request.decisionNote}` : ""}
              </div>
            ) : null}
            {request.status === "PROPOSED" &&
            request.proposedBy.userId === user.id ? (
              <Typography.Text type="secondary">
                {t("decision.exceptions.waitSecond")}
              </Typography.Text>
            ) : canDecide && request.status === "PROPOSED" ? (
              <Space style={{ marginTop: 6 }}>
                <Button
                  size="small"
                  color="green"
                  variant="solid"
                  loading={decide.isPending}
                  onClick={() =>
                    decide.mutate({ id: request.id, approve: true })
                  }
                  data-testid="exception-approve"
                >
                  {t("decision.exceptions.approve")}
                </Button>
                <Button
                  size="small"
                  danger
                  loading={decide.isPending}
                  onClick={() =>
                    decide.mutate({ id: request.id, approve: false })
                  }
                >
                  {t("decision.exceptions.reject")}
                </Button>
              </Space>
            ) : null}
          </div>
        ))
      ) : (
        <Typography.Text type="secondary">
          {t("decision.exceptions.none")}
        </Typography.Text>
      )}
      {canPropose && candidates.length > 0 ? (
        <Space orientation="vertical" style={{ width: "100%", marginTop: 12 }}>
          <Select
            style={{ width: "100%" }}
            aria-label={t("decisionLite.exceptions.pick")}
            placeholder={t("decisionLite.exceptions.pick")}
            value={eventId}
            onChange={setEventId}
            options={candidates.map((e) => ({
              value: e.id,
              label: [td(`eventType.${e.eventType}`), e.documentId, e.id]
                .filter(Boolean)
                .join(" · "),
            }))}
            data-testid="exception-event"
          />
          <DemoFillButton
            disabled={!!reason.trim()}
            onClick={() =>
              setReason(
                t("decisionLite.exceptions.demoReason", {
                  milestone: milestoneId,
                }),
              )
            }
          >
            {tc("demoFill.action")}
          </DemoFillButton>
          <Input.TextArea
            rows={2}
            value={reason}
            maxLength={2000}
            showCount
            placeholder={t("decision.exceptions.reason")}
            onChange={(event) => setReason(event.target.value)}
            data-testid="exception-reason"
          />
          <Button
            color="orange"
            variant="outlined"
            disabled={!eventId || !reason.trim()}
            loading={propose.isPending}
            onClick={() => propose.mutate()}
            data-testid="exception-propose"
          >
            {t("decision.exceptions.propose")}
          </Button>
        </Space>
      ) : canPropose && !requests.length ? (
        <div>
          <Typography.Text type="secondary">
            {t("restore.noExceptionCandidates")}
          </Typography.Text>
        </div>
      ) : null}
    </>
  );
}

export function ExceptionPanel({ milestoneId }: { milestoneId: string }) {
  const { t } = useTranslation("milestones");
  const user = useCurrentUser();
  const permitted = usePermission("exceptions:read");
  const { hash } = useLocation();
  const section = useRef<HTMLElement>(null);
  const workspace = useQuery({
    queryKey: ["milestone-exceptions", milestoneId, user.id],
    enabled: permitted,
    queryFn: ({ signal }) => listExceptions(milestoneId, signal),
    retry: false,
  });
  useEffect(() => {
    if (permitted && hash === "#exceptions")
      section.current?.scrollIntoView?.({ block: "start" });
  }, [hash, permitted]);
  if (!permitted) return null;
  return (
    <section id="exceptions" ref={section} style={{ scrollMarginTop: 72 }}>
      <SideSection title={t("decisionLite.exceptions.title")}>
        {workspace.isPending ? (
          <PageState kind="loading" />
        ) : workspace.isError ? (
          <PageState kind="error" onRetry={() => void workspace.refetch()} />
        ) : (
          <ExceptionPanelAvailable
            milestoneId={milestoneId}
            data={workspace.data}
          />
        )}
      </SideSection>
    </section>
  );
}

import { useState } from "react";
import { App, Button, Form, Input } from "antd";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Can } from "@/shared/auth/Can";
import { proposeException, refreshWorkflow } from "../api";
import { useApiErrorMessage } from "../hooks/useApiErrorMessage";
import { UnavailablePanel } from "./UnavailablePanel";
export function LiveExceptionPanel({ milestoneId }: { milestoneId: string }) {
  const { t } = useTranslation("milestones");
  const { message } = App.useApp();
  const client = useQueryClient();
  const failed = useApiErrorMessage();
  const [eventId, setEventId] = useState("");
  const [reason, setReason] = useState("");
  const proposal = useMutation({
    mutationFn: () => proposeException(milestoneId, { eventId, reason }),
    onSuccess: async () => {
      message.success(t("restore.exceptionSubmitted"));
      setEventId("");
      setReason("");
      await refreshWorkflow(client);
    },
    onError: failed,
  });
  return (
    <UnavailablePanel
      titleKey="restore.exceptionsTitle"
      featureKey="exceptions"
    >
      <Can permission="exceptions:propose">
        <Form layout="vertical" onFinish={() => proposal.mutate()}>
          <Form.Item label={t("restore.eventId")}>
            <Input
              aria-label={t("restore.eventId")}
              value={eventId}
              onChange={(e) => setEventId(e.target.value)}
            />
          </Form.Item>
          <Form.Item label={t("restore.reason")}>
            <Input.TextArea
              aria-label={t("restore.reason")}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </Form.Item>
          <Button
            htmlType="submit"
            disabled={!eventId.trim() || !reason.trim()}
            loading={proposal.isPending}
          >
            {t("restore.proposeException")}
          </Button>
        </Form>
      </Can>
    </UnavailablePanel>
  );
}

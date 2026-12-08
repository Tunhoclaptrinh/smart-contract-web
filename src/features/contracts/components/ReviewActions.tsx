import "../registerLocales";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { App, Button, Form, Input, Modal, Space } from "antd";
import type { ButtonProps } from "antd";
import { REASON } from "../lib/review";
import type { ReviewAction } from "../types";

/** How each step looks: the step that moves the review on is the main one. */
const LOOK: Record<ReviewAction, ButtonProps> = {
  SEND_TO_SIGN: { type: "primary" },
  REOPEN: {},
  CONFIRM: { type: "primary", color: "green", variant: "solid" },
  REQUEST_CHANGES: { color: "orange", variant: "outlined" },
  CANCEL: { danger: true },
};

/**
 * The review steps the member may take (`reviewActions`). A step with a reason opens a form; the
 * others ask once before sending, since they cannot be undone from this screen.
 */
export function ReviewActions({
  actions,
  version,
  busy,
  onAct,
}: {
  actions: ReviewAction[];
  version: number;
  busy?: ReviewAction;
  /** Sends the step for the version shown when it was started; settles when the service answered. */
  onAct: (
    action: ReviewAction,
    version: number,
    reason?: string,
  ) => Promise<unknown>;
}) {
  const { t } = useTranslation("contracts");
  const { modal } = App.useApp();
  // The step asking for a reason, and the version shown when it was opened.
  const [asking, setAsking] = useState<{
    action: ReviewAction;
    version: number;
  }>();
  const [sending, setSending] = useState(false);
  const [form] = Form.useForm<{ reason: string }>();

  const start = (action: ReviewAction) => {
    if (REASON[action]) {
      form.resetFields();
      setAsking({ action, version });
      return;
    }
    const shown = version;
    modal.confirm({
      title: t(`review.actions.${action}`),
      content: t(`review.confirm.${action}`, { version }),
      okText: t("review.confirm.ok"),
      cancelText: t("review.confirm.cancel"),
      // An error is shown on the page; the dialog closes either way.
      onOk: () => onAct(action, shown).catch(() => undefined),
    });
  };
  // The form stays open, with what was typed, until the step succeeds.
  const submit = async ({ reason }: { reason?: string }) => {
    if (!asking) return;
    setSending(true);
    try {
      await onAct(asking.action, asking.version, reason?.trim() || undefined);
      setAsking(undefined);
    } catch {
      // The page shows why.
    } finally {
      setSending(false);
    }
  };
  const action = asking?.action;

  // A variable, not an inline literal: Ant Design's ButtonProps has no data-* keys, and TypeScript
  // only checks extra keys on literals, so the test id rides along without a cast.
  const reasonSubmit: ButtonProps & { "data-testid": string } = {
    danger: action === "CANCEL",
    "data-testid": "reason-submit",
  };
  return (
    <>
      <Space wrap>
        {actions.map((action) => (
          <Button
            key={action}
            {...LOOK[action]}
            loading={busy === action}
            disabled={!!busy && busy !== action}
            onClick={() => start(action)}
            data-testid={`review-${action}`}
          >
            {t(`review.actions.${action}`)}
          </Button>
        ))}
      </Space>
      <Modal
        open={!!asking}
        title={action ? t(`review.actions.${action}`) : null}
        okText={action ? t(`review.actions.${action}`) : undefined}
        confirmLoading={sending}
        cancelText={t("review.confirm.cancel")}
        okButtonProps={reasonSubmit}
        onOk={() => form.submit()}
        onCancel={() => setAsking(undefined)}
        destroyOnHidden
      >
        <Form form={form} layout="vertical" onFinish={submit}>
          <Form.Item
            name="reason"
            label={action ? t(`review.reason.${action}`) : null}
            rules={[
              {
                required: action ? REASON[action] === "required" : false,
                whitespace: true,
                message: t("review.reason.required"),
              },
              { max: 1000 },
            ]}
          >
            <Input.TextArea
              autoSize={{ minRows: 3, maxRows: 8 }}
              maxLength={1000}
              placeholder={
                action ? t(`review.reason.${action}Placeholder`) : undefined
              }
              data-testid="reason-text"
            />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}

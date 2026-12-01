import { useState } from "react";
import { useTranslation } from "react-i18next";
import { App, Button, Form, Input, Modal, Space } from "antd";
import type { ButtonProps } from "antd";
import { REASON } from "../lib/review";
import type { ReviewAction } from "../types";

/** How each step looks: the step that moves the review on is the main one. */
const LOOK: Record<ReviewAction, ButtonProps> = {
  SUBMIT_REVIEW: { type: "primary" },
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
  onAct: (action: ReviewAction, reason?: string) => void;
}) {
  const { t } = useTranslation("contracts");
  const { modal } = App.useApp();
  const [asking, setAsking] = useState<ReviewAction>();
  const [form] = Form.useForm<{ reason: string }>();

  const start = (action: ReviewAction) => {
    if (REASON[action]) {
      form.resetFields();
      setAsking(action);
      return;
    }
    modal.confirm({
      title: t(`review.actions.${action}`),
      content: t(`review.confirm.${action}`, { version }),
      okText: t("review.confirm.ok"),
      cancelText: t("review.confirm.cancel"),
      onOk: () => onAct(action),
    });
  };
  const submit = ({ reason }: { reason?: string }) => {
    if (!asking) return;
    onAct(asking, reason?.trim() || undefined);
    setAsking(undefined);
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
        title={asking ? t(`review.actions.${asking}`) : null}
        okText={asking ? t(`review.actions.${asking}`) : undefined}
        cancelText={t("review.confirm.cancel")}
        okButtonProps={
          {
            danger: asking === "CANCEL",
            "data-testid": "reason-submit",
          } as ButtonProps
        }
        onOk={() => form.submit()}
        onCancel={() => setAsking(undefined)}
        destroyOnHidden
      >
        <Form form={form} layout="vertical" onFinish={submit}>
          <Form.Item
            name="reason"
            label={asking ? t(`review.reason.${asking}`) : null}
            rules={[
              {
                required: asking ? REASON[asking] === "required" : false,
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
                asking ? t(`review.reason.${asking}Placeholder`) : undefined
              }
              data-testid="reason-text"
            />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}

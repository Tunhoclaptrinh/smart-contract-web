import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Input, List, Space, Typography } from "antd";
import { SendOutlined } from "@ant-design/icons";
import { formatDateTime } from "@/shared/lib/format";
import { PageState } from "@/shared/ui/PageState";
import { listComments, postComment } from "../api";
import { useErrorText } from "../lib/errorText";
import { problemOf } from "../lib/draftForm";
import { StepSection } from "./StepSection";

/** The most a comment may hold (`CommentDto`, openapi.yaml). */
const MAX_LENGTH = 2000;

/**
 * The review thread of a contract, oldest first: members of both parties ask and answer while
 * the terms are discussed; it closes from AGREED on (409 CONTRACT_LOCKED).
 */
export function CommentThread({
  contractId,
  member,
  open,
  userId,
  onLocked,
}: {
  contractId: string;
  /** The caller is of one of the parties; a reader of neither only reads. */
  member: boolean;
  /** Whether new comments are taken (`canComment`). */
  open: boolean;
  userId: string;
  /** The thread closed meanwhile (409 CONTRACT_LOCKED): the page reloads the contract. */
  onLocked: () => void;
}) {
  const { t } = useTranslation("contracts");
  const { t: td } = useTranslation("domain");
  const errorText = useErrorText();
  const queryClient = useQueryClient();
  const [text, setText] = useState("");
  const key = ["contract-comments", contractId];
  const comments = useQuery({
    queryKey: key,
    queryFn: () => listComments(contractId),
  });
  const send = useMutation({
    mutationFn: () => postComment(contractId, text.trim()),
    onSuccess: () => {
      setText("");
      void queryClient.invalidateQueries({ queryKey: key });
    },
    onError: (error) => {
      if (problemOf(error).code === "CONTRACT_LOCKED") onLocked();
    },
  });
  const failed = send.isError ? errorText(problemOf(send.error).code) : null;

  return (
    <StepSection title={t("review.comments.title")}>
      {comments.isError ? (
        <PageState kind="error" onRetry={() => void comments.refetch()} />
      ) : (
        <List
          loading={comments.isPending}
          dataSource={comments.data ?? []}
          locale={{ emptyText: t("review.comments.empty") }}
          renderItem={(comment) => (
            <List.Item data-testid="comment">
              <List.Item.Meta
                title={
                  <Space size={8} wrap>
                    <Typography.Text strong>
                      {comment.userId === userId
                        ? t("review.comments.you")
                        : comment.userId}
                    </Typography.Text>
                    <Typography.Text type="secondary">
                      {td(`side.${comment.party}`)}
                    </Typography.Text>
                    <Typography.Text type="secondary">
                      {formatDateTime(comment.createdAt)}
                    </Typography.Text>
                  </Space>
                }
                description={
                  <Typography.Paragraph
                    style={{ margin: 0, whiteSpace: "pre-wrap" }}
                  >
                    {comment.text}
                  </Typography.Paragraph>
                }
              />
            </List.Item>
          )}
        />
      )}
      {!member ? null : open ? (
        <Space orientation="vertical" style={{ width: "100%", marginTop: 12 }}>
          {failed ? <Alert type="error" showIcon title={failed} /> : null}
          <Input.TextArea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t("review.comments.placeholder")}
            aria-label={t("review.comments.placeholder")}
            maxLength={MAX_LENGTH}
            autoSize={{ minRows: 2, maxRows: 6 }}
            data-testid="comment-text"
          />
          <Button
            type="primary"
            icon={<SendOutlined />}
            disabled={!text.trim()}
            loading={send.isPending}
            onClick={() => send.mutate()}
            data-testid="comment-send"
          >
            {t("review.comments.send")}
          </Button>
        </Space>
      ) : (
        <Alert type="info" showIcon title={t("review.comments.closed")} />
      )}
    </StepSection>
  );
}

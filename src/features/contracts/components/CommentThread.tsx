import "../registerLocales";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Avatar, Button, Input, Skeleton } from "antd";
import {
  CloseOutlined,
  MessageOutlined,
  SendOutlined,
} from "@ant-design/icons";
import { formatDate, formatDateTime, formatTime } from "@/shared/lib/format";
import { PageState } from "@/shared/ui/PageState";
import { listComments, postComment } from "../api";
import { useErrorText } from "../lib/errorText";
import { problemOf } from "../lib/draftForm";
import type { ContractComment, Party } from "../types";
import styles from "./CommentThread.module.css";

/** The most a comment may hold (`CommentDto`, openapi.yaml). */
const MAX_LENGTH = 2000;
/** Messages of one person this close together read as one block: the name shows once. */
const GROUP_MS = 5 * 60 * 1000;
const AVATAR_COLOR: Record<Party, string> = {
  BUYER: "var(--color-primary)",
  SUPPLIER: "var(--color-success, #389e0d)",
};

/** "Phú Minh Technology JSC" → "P": the letter on the avatar of the other party's people. */
export function initialOf(name: string): string {
  return (name.trim()[0] ?? "?").toUpperCase();
}

/** How often an open contract page looks for new messages, so the thread reads like a chat. */
const POLL_MS = 15_000;

/** The review thread of one contract; the dock's badge and the chat share it. */
export const useComments = (contractId: string) =>
  useQuery({
    queryKey: ["contract-comments", contractId],
    queryFn: () => listComments(contractId),
    refetchInterval: POLL_MS,
  });

/** "S015 · Phú Minh Technology JSC" → "Phú Minh Technology JSC": the name people know. */
export const plainName = (name: string) => name.replace(/^[A-Z0-9-]+ · /, "");

/** The thread in order, with where a new day or a new sender's block starts. */
export function arrangeComments(comments: ContractComment[]) {
  return comments.map((comment, index) => {
    const before = comments[index - 1];
    const day = formatDate(comment.createdAt);
    const newDay = !before || formatDate(before.createdAt) !== day;
    const first =
      newDay ||
      before.userId !== comment.userId ||
      Date.parse(comment.createdAt) - Date.parse(before.createdAt) > GROUP_MS;
    return { comment, day: newDay ? day : null, first };
  });
}

/**
 * The review thread of a contract as a chat, oldest first: members of both parties ask and answer
 * while the terms are discussed, the caller's messages on the right. Enter sends, Shift+Enter
 * starts a new line. It closes from AGREED on (409 CONTRACT_LOCKED).
 */
export function CommentThread({
  contractId,
  party,
  open,
  userId,
  between,
  onLocked,
  onClose,
}: {
  contractId: string;
  /** The caller's side; none for a reader of neither party, who only reads. */
  party: Party | null;
  /** Whether new comments are taken (`canComment`). */
  open: boolean;
  userId: string;
  /** The two companies: under the title, and beside each message as who wrote it. */
  between: { buyer: string; supplier: string };
  /** The thread closed meanwhile (409 CONTRACT_LOCKED): the page reloads the contract. */
  onLocked: () => void;
  /** Closes the chat window it is shown in. */
  onClose?: () => void;
}) {
  const { t } = useTranslation("contracts");
  const { t: td } = useTranslation("domain");
  const errorText = useErrorText();
  const queryClient = useQueryClient();
  const [text, setText] = useState("");
  const log = useRef<HTMLDivElement>(null);
  const key = ["contract-comments", contractId];
  const comments = useComments(contractId);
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
  const items = comments.data ?? [];
  const today = formatDate(new Date());

  // The newest message stays in view, as in any chat; only the thread scrolls, not the page.
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [items.length]);
  const companyOf = (side: Party) =>
    plainName(side === "BUYER" ? between.buyer : between.supplier);
  const member = !!party;
  // As in a messenger: the header is who the caller talks to, the other party.
  const other: Party | null = party
    ? party === "BUYER"
      ? "SUPPLIER"
      : "BUYER"
    : null;

  const submit = () => {
    if (text.trim() && !send.isPending) send.mutate();
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      submit();
    }
  };

  return (
    <div className={styles.chat} data-testid="comment-thread">
      <header className={styles.header}>
        <div className={styles.who}>
          <span className={styles.headerAvatar}>
            {other ? (
              <Avatar size={40} style={{ background: AVATAR_COLOR[other] }}>
                {initialOf(companyOf(other))}
              </Avatar>
            ) : (
              <Avatar.Group size={32}>
                <Avatar style={{ background: AVATAR_COLOR.BUYER }}>
                  {initialOf(companyOf("BUYER"))}
                </Avatar>
                <Avatar style={{ background: AVATAR_COLOR.SUPPLIER }}>
                  {initialOf(companyOf("SUPPLIER"))}
                </Avatar>
              </Avatar.Group>
            )}
            <span
              className={[styles.status, open ? styles.live : ""].join(" ")}
              aria-hidden
            />
          </span>
          <div className={styles.whoText}>
            <h3 className={styles.headerTitle} data-testid="comment-with">
              {other ? companyOf(other) : t("review.comments.title")}
            </h3>
            <div className={styles.headerSub}>
              {other
                ? td(`side.${other}`)
                : t("review.comments.between", {
                    buyer: companyOf("BUYER"),
                    supplier: companyOf("SUPPLIER"),
                  })}
              <span className={styles.sep}>·</span>
              <span className={open ? styles.liveText : undefined}>
                {t(open ? "review.comments.live" : "review.comments.ended")}
              </span>
            </div>
          </div>
        </div>
        {onClose ? (
          <Button
            type="text"
            icon={<CloseOutlined />}
            onClick={onClose}
            aria-label={t("review.comments.close")}
            data-testid="comment-close"
          />
        ) : null}
      </header>

      <div ref={log} className={styles.messages} role="log" aria-live="polite">
        {comments.isError ? (
          <PageState kind="error" onRetry={() => void comments.refetch()} />
        ) : comments.isPending ? (
          <Skeleton active avatar paragraph={{ rows: 2 }} />
        ) : !items.length ? (
          <div className={styles.empty}>
            <MessageOutlined className={styles.emptyIcon} />
            <div>{t("review.comments.empty")}</div>
          </div>
        ) : (
          arrangeComments(items).map(({ comment, day, first }) => {
            const mine = comment.userId === userId;
            const company = companyOf(comment.party);
            return (
              <div key={comment.id} style={{ display: "contents" }}>
                {day ? (
                  <div className={styles.day}>
                    {day === today ? t("review.comments.today") : day}
                  </div>
                ) : null}
                <div
                  className={[
                    styles.row,
                    mine ? styles.mine : "",
                    first ? styles.first : "",
                  ].join(" ")}
                  data-testid="comment"
                >
                  {/* The caller's own messages need no avatar: they sit on the right. */}
                  {mine ? null : (
                    <div className={styles.avatarSlot}>
                      {first ? (
                        <Avatar
                          size={32}
                          style={{ background: AVATAR_COLOR[comment.party] }}
                          aria-hidden
                        >
                          {initialOf(company)}
                        </Avatar>
                      ) : null}
                    </div>
                  )}
                  <div className={styles.body}>
                    {first ? (
                      <div className={styles.sender} title={comment.userId}>
                        <span className={styles.senderName}>
                          {mine ? t("review.comments.you") : company}
                        </span>
                        <span className={styles.senderSide}>
                          {td(`side.${comment.party}`)}
                        </span>
                      </div>
                    ) : null}
                    <div
                      className={styles.bubble}
                      title={formatDateTime(comment.createdAt)}
                    >
                      {comment.text}
                    </div>
                    <time className={styles.time} dateTime={comment.createdAt}>
                      {formatTime(comment.createdAt)}
                    </time>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {!member ? null : open ? (
        <div className={styles.composer}>
          {failed ? (
            <Alert
              type="error"
              showIcon
              title={failed}
              style={{ marginBottom: 8 }}
            />
          ) : null}
          <div className={styles.box}>
            <Input.TextArea
              variant="borderless"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder={t("review.comments.placeholder")}
              aria-label={t("review.comments.placeholder")}
              maxLength={MAX_LENGTH}
              autoSize={{ minRows: 1, maxRows: 5 }}
              autoFocus
              data-testid="comment-text"
            />
            <Button
              type="primary"
              shape="circle"
              icon={<SendOutlined />}
              disabled={!text.trim()}
              loading={send.isPending}
              onClick={submit}
              aria-label={t("review.comments.send")}
              data-testid="comment-send"
            />
          </div>
          <div className={styles.hint}>
            <span>{t("review.comments.hint")}</span>
            <span>
              {text.length}/{MAX_LENGTH}
            </span>
          </div>
        </div>
      ) : (
        <div className={styles.notice}>
          <Alert type="info" showIcon title={t("review.comments.closed")} />
        </div>
      )}
    </div>
  );
}

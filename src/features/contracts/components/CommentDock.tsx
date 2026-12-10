import "../registerLocales";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Badge, Button, Tooltip } from "antd";
import { CloseOutlined, MessageOutlined } from "@ant-design/icons";
import type { ContractComment, Party } from "../types";
import { CommentThread, useComments } from "./CommentThread";
import styles from "./CommentDock.module.css";

const seenKey = (contractId: string) => `scw.comments.seen.${contractId}`;

/** Messages of the other people written after the caller last opened the chat. */
export function unreadCount(
  comments: ContractComment[],
  userId: string,
  seenAt: string | null,
): number {
  return comments.filter(
    (comment) =>
      comment.userId !== userId && (!seenAt || comment.createdAt > seenAt),
  ).length;
}

/**
 * The review thread as a messaging corner: a round button bottom right, with how many new
 * messages wait, that opens a small chat window above it (the whole screen on a phone). What
 * was read is kept per contract in this browser; the service keeps no read marks.
 */
export function CommentDock({
  contractId,
  initiallyOpen = false,
  ...thread
}: {
  contractId: string;
  initiallyOpen?: boolean;
  party: Party | null;
  open: boolean;
  userId: string;
  between: { buyer: string; supplier: string };
  onLocked: () => void;
}) {
  const { t } = useTranslation("contracts");
  const [shown, setShown] = useState(initiallyOpen);
  const [seenAt, setSeenAt] = useState(() =>
    localStorage.getItem(seenKey(contractId)),
  );
  const comments = useComments(contractId).data ?? [];
  const latest = comments.at(-1)?.createdAt ?? null;
  const unread = shown ? 0 : unreadCount(comments, thread.userId, seenAt);

  // While the chat is open, everything in it counts as read.
  useEffect(() => {
    if (!shown || !latest) return;
    localStorage.setItem(seenKey(contractId), latest);
    setSeenAt(latest);
  }, [shown, latest, contractId]);

  useEffect(() => {
    if (!shown) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setShown(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shown]);

  return (
    <>
      {shown ? (
        <div
          className={styles.window}
          role="dialog"
          aria-label={t("review.comments.title")}
          data-testid="comment-window"
        >
          <CommentThread
            contractId={contractId}
            {...thread}
            onClose={() => setShown(false)}
          />
        </div>
      ) : null}
      <div className={[styles.dock, shown ? styles.dockOpen : ""].join(" ")}>
        <Tooltip
          title={t(shown ? "review.comments.close" : "review.comments.open")}
          placement="left"
        >
          <Badge count={unread} offset={[-6, 6]}>
            <Button
              type="primary"
              shape="circle"
              className={styles.fab}
              icon={shown ? <CloseOutlined /> : <MessageOutlined />}
              onClick={() => setShown((current) => !current)}
              aria-label={t(
                shown ? "review.comments.close" : "review.comments.open",
              )}
              aria-expanded={shown}
              data-testid="comment-dock"
            />
          </Badge>
        </Tooltip>
      </div>
    </>
  );
}

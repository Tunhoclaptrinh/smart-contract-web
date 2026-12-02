import { Button, Empty, Input, Tag } from "antd";
import { useTranslation } from "react-i18next";
import { formatDateTime } from "@/shared/lib/format";
import { SideSection } from "@/shared/ui/SidePanel";
import type { Dispute } from "../api";
import styles from "./SubmissionPanel.module.css";

export function SubmissionPanel({
  disputes,
  canOpen,
  pending,
  onSubmit,
}: {
  disputes: Dispute[];
  canOpen: boolean;
  pending: boolean;
  onSubmit: (note: string) => void;
}) {
  const { t } = useTranslation("execution");
  return (
    <SideSection title={t("disputes.submission")}>
      {disputes.length === 0 && (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={t("disputes.empty")}
        />
      )}
      {disputes.map((item) => (
        <article key={item.id} className={styles.message}>
          <div className={styles.author}>
            <Tag color={item.status === "OPEN" ? "warning" : "success"}>
              {t(`disputes.${item.status}`)}
            </Tag>
            <time className={styles.time} dateTime={item.openedAt}>
              {formatDateTime(item.openedAt)}
            </time>
          </div>
          <p>{item.note}</p>
          {item.history.map(({ kind, note, at }, index) => (
            <div className={styles.message} key={`${at}-${index}`}>
              <strong>{t(`historyKind.${kind}`)}</strong>
              <time className={styles.time} dateTime={at}>
                {formatDateTime(at)}
              </time>
              <p>{note}</p>
            </div>
          ))}
        </article>
      ))}
      {canOpen && (
        <form
          className={styles.message}
          onSubmit={(event) => {
            event.preventDefault();
            const note = new FormData(event.currentTarget).get("note");
            if (typeof note === "string" && note.trim()) onSubmit(note.trim());
          }}
        >
          <Input.TextArea
            name="note"
            aria-label={t("disputes.reason")}
            placeholder={t("disputes.reason")}
            maxLength={4000}
            rows={4}
            required
          />
          <Button type="primary" htmlType="submit" loading={pending}>
            {t("openDispute")}
          </Button>
        </form>
      )}
    </SideSection>
  );
}

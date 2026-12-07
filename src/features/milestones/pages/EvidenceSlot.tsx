import { useState, type DragEvent } from "react";
import { Alert, Tag } from "antd";
import { useTranslation } from "react-i18next";
import { Money } from "@/shared/ui/Money";
import type { InvoiceInput, PendingItem } from "../api";
import { PdfTile } from "../components/PdfTile";
import styles from "./EvidenceSubmissionPage.module.css";

export interface EvidenceDraft {
  file: File;
  invoice?: InvoiceInput;
}

const formats = ".pdf,.png,.jpg,.jpeg,.docx,.xlsx";
export const isEvidenceFile = (file: File) =>
  file.size > 0 &&
  file.size <= 20 * 1024 * 1024 &&
  /\.(pdf|png|jpe?g|docx|xlsx)$/i.test(file.name);

export function EvidenceSlot({
  item,
  draft,
  enabled,
  showSide,
  busy,
  focused,
  label,
  onPick,
  onRemove,
}: {
  item: PendingItem;
  draft?: EvidenceDraft;
  enabled: boolean;
  showSide: boolean;
  busy: boolean;
  focused: boolean;
  label?: string;
  onPick: (file: File) => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation(["execution", "domain", "milestones"]);
  const [dragging, setDragging] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const name =
    item.subject === "OTHER"
      ? t("supportingEvidenceFile")
      : t(`domain:eventType.${item.subject}`, {
          defaultValue: t(`condition.${item.subject}`, {
            defaultValue: t("condition.unknown"),
          }),
        });
  const pick = (file?: File) => {
    if (!file || busy) return;
    const valid = isEvidenceFile(file);
    setInvalid(!valid);
    if (valid) onPick(file);
  };
  const drop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setDragging(false);
    pick(event.dataTransfer.files[0]);
  };
  return (
    <div
      data-testid="evidence-slot"
      className={focused ? styles.slotFocus : undefined}
    >
      {draft ? (
        <div className={`${styles.file} ${styles.fileActive}`}>
          <div className={styles.fileRow}>
            {/\.pdf$/i.test(draft.file.name) && <PdfTile variant="unsigned" />}
            <div className={styles.fileInfo}>
              <strong>{name}</strong>
              <div
                className={styles.fileMeta}
                style={{ overflowWrap: "anywhere" }}
              >
                {draft.file.name}
              </div>
              {draft.invoice && (
                <Money value={draft.invoice.amountVnd} context="full" />
              )}
            </div>
            <Tag color="blue">{t("milestones:submit.file.ready")}</Tag>
            <button
              type="button"
              className={`${styles.textButton} ${styles.textButtonDanger}`}
              onClick={onRemove}
              disabled={busy}
            >
              {t("removeFile")}
            </button>
          </div>
        </div>
      ) : !enabled ? (
        <div
          className={`${styles.file} ${item.state === "DONE" ? styles.fileSigned : styles.fileExtra}`}
        >
          <PdfTile variant={item.state === "DONE" ? "signed" : "plain"} />
          <div className={styles.fileInfo}>
            <strong>{name}</strong>
          </div>
          {showSide && <Tag>{t(`domain:side.${item.side}`)}</Tag>}
          <Tag color={item.state === "DONE" ? "success" : "default"}>
            {t(`conditionState.${item.state}`)}
          </Tag>
        </div>
      ) : (
        <label
          className={`${styles.file} ${styles.fileEmpty} ${styles.dropzone} ${styles.slotDropzone} ${dragging ? styles.dropzoneActive : ""}`}
          onDragOver={(event) => {
            event.preventDefault();
            if (!busy) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={drop}
        >
          <PdfTile variant="unsigned" />
          <span className={styles.fileInfo}>
            <strong>{name}</strong>
            <span className={styles.fileMeta}>
              {" "}
              · {t("milestones:submit.file.empty")}
            </span>
          </span>
          <span className={styles.textButton}>
            {t("milestones:submit.file.choose")}
          </span>
          <input
            type="file"
            accept={formats}
            className={styles.fileInput}
            disabled={busy}
            aria-label={
              label ??
              t("milestones:submit.file.chooseAria", { document: name })
            }
            data-testid={`evidence-input-${item.subject}`}
            onChange={(event) => {
              pick(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
        </label>
      )}
      {invalid && (
        <Alert type="error" showIcon title={t("invalidEvidenceFile")} />
      )}
    </div>
  );
}

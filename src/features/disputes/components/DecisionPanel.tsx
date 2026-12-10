import { useId, useState } from "react";
import { Button, Input } from "antd";
import { useTranslation } from "react-i18next";
import { SideSection } from "@/shared/ui/SidePanel";
import styles from "./DecisionPanel.module.css";

type Option = "RESOLVE" | "REQUEST_INFO";

export function DecisionPanel({
  pending,
  onSubmit,
}: {
  pending: boolean;
  onSubmit: (data: { option: Option; note: string }) => void;
}) {
  const { t } = useTranslation("execution");
  const name = useId();
  const [option, setOption] = useState<Option>("RESOLVE");
  const [note, setNote] = useState("");
  return (
    <SideSection title={t("disputes.resolution")}>
      <div className={styles.options}>
        {(["RESOLVE", "REQUEST_INFO"] as const).map((value) => (
          <label
            key={value}
            className={option === value ? styles.optionSelected : styles.option}
          >
            <input
              type="radio"
              name={name}
              className={styles.radio}
              value={value}
              checked={option === value}
              disabled={pending}
              onChange={() => setOption(value)}
            />
            <span className={styles.indicator} aria-hidden />
            <strong>{t(`disputes.${value}`)}</strong>
          </label>
        ))}
      </div>
      <div className={styles.noteBlock}>
        <Input.TextArea
          aria-label={t("note")}
          placeholder={t("note")}
          value={note}
          maxLength={4000}
          onChange={(event) => setNote(event.target.value)}
          rows={3}
        />
      </div>
      <div className={styles.actions}>
        <Button
          type="primary"
          loading={pending}
          disabled={!note.trim()}
          onClick={() => onSubmit({ option, note: note.trim() })}
        >
          {t(`disputes.${option}`)}
        </Button>
      </div>
    </SideSection>
  );
}

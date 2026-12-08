import { useId, useState } from "react";
import { Alert, Button, Input, Modal } from "antd";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { CodeValue } from "../audit-ui";
import styles from "../Audit.module.css";

type HashKind = "entry" | "previous" | "head" | "anchor";

export function AuditHash({
  value,
  kind,
  source,
  sequence,
  compact,
}: {
  value: string | null | undefined;
  kind: HashKind;
  source: string;
  sequence: number;
  compact?: boolean;
}) {
  const { t } = useTranslation("audit");
  const inputId = useId();
  const [open, setOpen] = useState(false);
  const [candidate, setCandidate] = useState("");
  const [result, setResult] = useState<"match" | "mismatch" | "invalid" | null>(
    null,
  );
  const label = t(`hashCheck.kinds.${kind}.label`);
  const normalized = candidate.trim().toLowerCase();
  const compare = () => {
    if (!/^[a-f0-9]{64}$/.test(normalized)) setResult("invalid");
    else setResult(normalized === value?.toLowerCase() ? "match" : "mismatch");
  };

  if (!value) return <CodeValue value={value} />;

  return (
    <div className={styles.hashValue}>
      <CodeValue
        value={value}
        compact={compact}
        copyLabel={t("hashCheck.copy", { label })}
        copiedLabel={t("hashCheck.copied")}
      />
      {/^[a-f0-9]{64}$/i.test(value) && (
        <Button
          type="link"
          className={styles.hashAction}
          aria-label={t("hashCheck.open", { label })}
          onClick={() => {
            setCandidate("");
            setResult(null);
            setOpen(true);
          }}
        >
          {t("hashCheck.compare")}
        </Button>
      )}
      {open && (
        <Modal
          open
          title={t("hashCheck.open", { label })}
          onCancel={() => setOpen(false)}
          footer={null}
        >
          <div className={styles.hashDialog}>
            <div>
              <p>{t(`hashCheck.kinds.${kind}.hint`, { source, sequence })}</p>
              <CodeValue
                value={value}
                copyLabel={t("hashCheck.copy", { label })}
                copiedLabel={t("hashCheck.copied")}
              />
            </div>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                compare();
              }}
              className={styles.hashDialog}
            >
              <label htmlFor={inputId}>{t("hashCheck.reference")}</label>
              <Input
                id={inputId}
                value={candidate}
                onChange={(event) => {
                  setCandidate(event.target.value);
                  setResult(null);
                }}
                autoComplete="off"
                spellCheck={false}
                status={result === "invalid" ? "error" : undefined}
              />
              <Button htmlType="submit" type="primary">
                {t("hashCheck.check")}
              </Button>
            </form>
            {result && (
              <Alert
                type={result === "match" ? "success" : "warning"}
                showIcon
                title={t(`hashCheck.${result}`)}
              />
            )}
            <p>{t("hashCheck.scope")}</p>
            <Link to="/guide/integrity" onClick={() => setOpen(false)}>
              {t("hashCheck.guide")}
            </Link>
          </div>
        </Modal>
      )}
    </div>
  );
}

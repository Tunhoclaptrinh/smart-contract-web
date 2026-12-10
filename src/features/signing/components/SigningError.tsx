import { Alert } from "antd";
import { useTranslation } from "react-i18next";
import { signingErrorCode } from "../lib/ui";

export function SigningError({ error }: { error: unknown }) {
  const { t } = useTranslation("signing");
  if (!error) return null;
  return (
    <Alert
      type="error"
      showIcon
      role="alert"
      title={t(`errors.${signingErrorCode(error)}`, {
        defaultValue: t("errors.UNKNOWN"),
      })}
    />
  );
}

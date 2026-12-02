import { App as AntApp } from "antd";
import { useTranslation } from "react-i18next";
import { ApiError } from "@scw/api-client";

/** Preserve RFC 9457 status semantics while showing translated business problems. */
export function useApiErrorMessage() {
  const { t: td, i18n } = useTranslation("domain");
  const { t } = useTranslation("milestones");
  const { message } = AntApp.useApp();
  return (error: unknown) => {
    const code = error instanceof ApiError ? error.code : "UNKNOWN";
    const fallback =
      error instanceof ApiError && error.status === 403
        ? t("restore.permissionDenied")
        : error instanceof ApiError && error.status === 409
          ? t("restore.conflict")
          : td("errors.UNKNOWN");
    return message.error(
      i18n.exists(`domain:errors.${code}`) ? td(`errors.${code}`) : fallback,
    );
  };
}

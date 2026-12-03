import { ApiError } from "@scw/api-client";
import { Alert, Button } from "antd";
import { useTranslation } from "react-i18next";
import { PageState } from "@/shared/ui/PageState";

/** Only the explicit decision 404 is empty; other RFC 9457 errors remain errors. */
export function DecisionReadState({
  error,
  empty,
  pending,
  denied,
  retry,
}: {
  error?: unknown;
  empty?: boolean;
  pending?: boolean;
  denied?: boolean;
  retry?: () => void;
}) {
  const { t, i18n } = useTranslation("milestones");
  if (denied || (error instanceof ApiError && error.status === 403))
    return (
      <Alert
        type="warning"
        showIcon
        title={t("restore.permissionDenied")}
        action={
          retry ? (
            <Button onClick={retry}>{t("common:common.retry")}</Button>
          ) : undefined
        }
      />
    );
  if (error) {
    const code = error instanceof ApiError ? error.code : "UNKNOWN";
    const title =
      error instanceof ApiError && error.status === 503
        ? t("liveDecision.temporary")
        : i18n.exists(`domain:errors.${code}`)
          ? i18n.t(`domain:errors.${code}`)
          : t("liveDecision.failed");
    return (
      <Alert
        type="error"
        showIcon
        title={title}
        action={
          retry ? (
            <Button onClick={retry}>{t("common:common.retry")}</Button>
          ) : undefined
        }
      />
    );
  }
  if (pending) return <PageState kind="loading" />;
  if (empty)
    return (
      <Alert type="info" showIcon title={t("liveDecision.notEvaluated")} />
    );
  return null;
}

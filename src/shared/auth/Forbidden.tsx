import { useEffect, useState, type ReactNode } from "react";
import { Button, Result } from "antd";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router-dom";

export function Forbidden({ retry }: { retry?: () => void }) {
  const { t } = useTranslation("common");
  return (
    <Result
      status="403"
      title={t("access.forbiddenTitle")}
      subTitle={t("access.forbiddenBody")}
      data-testid="forbidden"
      extra={
        retry ? <Button onClick={retry}>{t("access.retry")}</Button> : undefined
      }
    />
  );
}

/** API authorization failures have one visible destination inside the application shell. */
export function ApiForbiddenBoundary({ children }: { children: ReactNode }) {
  const location = useLocation();
  const [deniedAt, setDeniedAt] = useState<string | null>(null);
  useEffect(() => {
    const denied = () => setDeniedAt(location.key);
    window.addEventListener("scw:forbidden", denied);
    return () => window.removeEventListener("scw:forbidden", denied);
  }, [location.key]);
  return deniedAt === location.key ? (
    <Forbidden retry={() => setDeniedAt(null)} />
  ) : (
    children
  );
}

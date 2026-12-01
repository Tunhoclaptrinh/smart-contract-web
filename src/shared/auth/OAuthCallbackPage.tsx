import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button, Spin, Typography } from "antd";
import { useTranslation } from "react-i18next";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { sanitizeReturnTo } from "../api/auth.api";
import { useDocumentTitle } from "../layout/useDocumentTitle";
import { AuthShell, errorCode } from "./AuthShell";
import { useSession } from "./session";

interface CallbackParams {
  code: string | null;
  accessToken: string | null;
  linked: string | null;
  error: string | null;
  returnTo: string;
}

export function parseOAuthCallbackParams(
  search: string,
  hash: string,
): CallbackParams {
  const query = new URLSearchParams(
    search.startsWith("?") ? search.slice(1) : search,
  );
  const fragment = new URLSearchParams(
    hash.startsWith("#") ? hash.slice(1) : hash,
  );
  const rawError =
    query.get("error") ?? fragment.get("error") ?? query.get("errorCode");
  const rawReturnTo = query.get("returnTo") ?? fragment.get("returnTo");
  const accessToken =
    fragment.get("access_token") ??
    fragment.get("accessToken") ??
    fragment.get("token");

  return {
    code: rawError ? null : query.get("code"),
    accessToken: rawError ? null : accessToken,
    linked: query.get("linked"),
    error: rawError,
    returnTo: sanitizeReturnTo(rawReturnTo, "/"),
  };
}

/**
 * Handles the OAuth redirect callback (`/auth/callback`):
 * - Immediately removes sensitive codes/tokens from the browser URL via `history.replaceState`
 * - Hydrates the Redux session through the `completeOAuthLogin` thunk
 * - Navigates only to a validated app-relative `returnTo` path
 */
export default function OAuthCallbackPage() {
  const { t } = useTranslation("common");
  const { user, status, completeOAuth } = useSession();
  const queryClient = useQueryClient();
  const location = useLocation();
  const navigate = useNavigate();
  useDocumentTitle(t("auth.sso.callbackTitle"));

  const [captured] = useState<CallbackParams>(() =>
    parseOAuthCallbackParams(
      location.search || window.location.search,
      location.hash || window.location.hash,
    ),
  );
  const [localError, setLocalError] = useState<string | null>(captured.error);
  const [completedTarget, setCompletedTarget] = useState<string | null>(null);
  const startedRef = useRef(false);

  useEffect(() => {
    const cleanPath = window.location.pathname || "/auth/callback";
    if (window.location.search || window.location.hash) {
      window.history.replaceState(null, "", cleanPath);
    }

    if (startedRef.current) return;
    startedRef.current = true;

    if (captured.error) {
      setLocalError(captured.error);
      return;
    }

    if (captured.linked) {
      void queryClient.invalidateQueries({ queryKey: ["auth", "oauth-links"] });
      const linkedTarget =
        captured.returnTo === "/" ? "/account" : captured.returnTo;
      void navigate(linkedTarget, {
        replace: true,
        state: { linked: captured.linked },
      });
      return;
    }

    if (!captured.code && !captured.accessToken) {
      setLocalError("INVALID_OAUTH_STATE");
      return;
    }

    void completeOAuth({
      code: captured.code,
      accessToken: captured.accessToken,
    })
      .then(() => {
        setCompletedTarget(captured.returnTo);
      })
      .catch((failure) => {
        setLocalError(errorCode(failure));
      });
  }, [captured, completeOAuth, navigate, queryClient]);

  if (completedTarget) {
    return <Navigate to={completedTarget} replace />;
  }

  if (user && !captured.linked && !captured.error && status === "succeeded") {
    return <Navigate to={captured.returnTo} replace />;
  }

  if (localError) {
    return (
      <AuthShell title={t("auth.sso.callbackTitle")} error={localError}>
        <Button
          type="primary"
          block
          size="large"
          onClick={() => void navigate("/login", { replace: true })}
          data-testid="oauth-back-login"
        >
          {t("auth.backToLogin")}
        </Button>
      </AuthShell>
    );
  }

  return (
    <AuthShell title={t("auth.sso.callbackTitle")}>
      <div
        role="status"
        aria-live="polite"
        data-testid="oauth-callback-loading"
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 12,
          padding: "24px 0",
        }}
      >
        <Spin size="large" />
        <Typography.Text type="secondary">
          {t("auth.sso.completing")}
        </Typography.Text>
      </div>
    </AuthShell>
  );
}

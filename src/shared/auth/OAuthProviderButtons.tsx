import type { ReactNode } from "react";
import { GithubOutlined, GoogleOutlined } from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { Button, Divider, Skeleton } from "antd";
import { useTranslation } from "react-i18next";
import { getProviders, startOAuth, type OAuthProvider } from "../api/auth.api";
import styles from "./OAuthProviderButtons.module.css";

const PROVIDER_ICON: Record<OAuthProvider, ReactNode> = {
  github: <GithubOutlined aria-hidden="true" />,
  google: <GoogleOutlined aria-hidden="true" />,
};

export interface OAuthProviderButtonsProps {
  /** Safe relative path returned to after OAuth finishes. */
  returnTo?: string | null;
  /** Optional override used in tests to capture OAuth redirects without leaving the page. */
  onStart?: (provider: OAuthProvider, returnTo?: string | null) => void;
  /** Disables SSO buttons while another auth request is running. */
  disabled?: boolean;
}

/**
 * Renders "Continue with GitHub/Google" buttons only for providers currently enabled on the API.
 * Shows a loading skeleton while querying providers and hides silently on network errors so email
 * sign-in/sign-up always stays usable.
 */
export function OAuthProviderButtons({
  returnTo,
  onStart,
  disabled,
}: OAuthProviderButtonsProps) {
  const { t } = useTranslation("common");
  const query = useQuery({
    queryKey: ["auth", "providers"],
    queryFn: getProviders,
    staleTime: 60_000,
    retry: false,
  });

  if (query.isPending) {
    return (
      <div
        className={styles.wrapper}
        role="status"
        aria-label={t("auth.sso.loadingProviders")}
        data-testid="oauth-providers-skeleton"
      >
        <Divider plain>{t("auth.sso.or")}</Divider>
        <div className={styles.buttons}>
          <Skeleton.Button active block style={{ height: 40 }} />
          <Skeleton.Button active block style={{ height: 40 }} />
        </div>
      </div>
    );
  }

  const providers = query.data ?? [];
  if (query.isError || providers.length === 0) return null;

  return (
    <div className={styles.wrapper} data-testid="oauth-providers">
      <Divider plain>{t("auth.sso.or")}</Divider>
      <div className={styles.buttons}>
        {providers.map((provider) => {
          const providerLabel = t(`auth.sso.providers.${provider}`, {
            defaultValue: provider,
          });
          const label = t("auth.sso.continueWith", {
            provider: providerLabel,
          });
          return (
            <Button
              key={provider}
              type="default"
              size="large"
              block
              disabled={disabled}
              icon={PROVIDER_ICON[provider]}
              className={styles.providerButton}
              aria-label={label}
              data-testid={`sso-btn-${provider}`}
              onClick={() =>
                onStart
                  ? onStart(provider, returnTo)
                  : startOAuth(provider, returnTo)
              }
            >
              {label}
            </Button>
          );
        })}
      </div>
    </div>
  );
}

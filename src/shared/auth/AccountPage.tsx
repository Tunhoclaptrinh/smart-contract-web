import { useState, type ReactNode } from "react";
import {
  DisconnectOutlined,
  GithubOutlined,
  GoogleOutlined,
  KeyOutlined,
  LinkOutlined,
  LogoutOutlined,
} from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Avatar,
  Button,
  Descriptions,
  Modal,
  Skeleton,
  Space,
  Tag,
  Typography,
} from "antd";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";
import {
  getOAuthLinks,
  getProviders,
  linkProvider,
  unlinkProvider,
  type OAuthLink,
  type OAuthProvider,
} from "../api/auth.api";
import { AppPage } from "../layout/AppPage";
import { useDocumentTitle } from "../layout/useDocumentTitle";
import { initialsOf } from "../lib/initials";
import { authErrorText, errorCode } from "./AuthShell";
import { useCurrentUser, useSession } from "./session";
import styles from "./AccountPage.module.css";

const PROVIDER_ICON: Record<OAuthProvider, ReactNode> = {
  github: <GithubOutlined aria-hidden="true" />,
  google: <GoogleOutlined aria-hidden="true" />,
};

export interface AccountPageProps {
  /** Optional override used in tests to inspect link authorization redirects. */
  onRedirect?: (url: string) => void;
}

/**
 * Signed-in account overview: displays the active Redux session details and manages linked SSO
 * providers (link new provider, confirm unlink via Modal, block unlinking last auth method when the
 * user has no password).
 */
export default function AccountPage({ onRedirect }: AccountPageProps = {}) {
  const { t } = useTranslation("common");
  const user = useCurrentUser();
  const { signOut } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  useDocumentTitle(t("auth.accountPage.title"));

  const linkedBanner = (location.state as { linked?: string } | null)?.linked;
  const [actionError, setActionError] = useState<string | null>(null);
  const [unlinkTarget, setUnlinkTarget] = useState<OAuthLink | null>(null);

  const providersQuery = useQuery({
    queryKey: ["auth", "providers"],
    queryFn: getProviders,
    retry: false,
  });

  const linksQuery = useQuery({
    queryKey: ["auth", "oauth-links"],
    queryFn: getOAuthLinks,
    retry: false,
  });

  const linkMutation = useMutation({
    mutationFn: (provider: OAuthProvider) => linkProvider(provider, "/account"),
    onSuccess: ({ authorizeUrl }) => {
      if (onRedirect) onRedirect(authorizeUrl);
      else window.location.assign(authorizeUrl);
    },
    onError: (failure) => setActionError(errorCode(failure)),
  });

  const unlinkMutation = useMutation({
    mutationFn: (provider: OAuthProvider) => unlinkProvider(provider),
    onSuccess: async () => {
      setUnlinkTarget(null);
      setActionError(null);
      await queryClient.invalidateQueries({
        queryKey: ["auth", "oauth-links"],
      });
    },
    onError: (failure) => {
      setUnlinkTarget(null);
      setActionError(errorCode(failure));
    },
  });

  const links = linksQuery.data?.links ?? [];
  const hasPassword = linksQuery.data?.hasPassword ?? true;
  const isLastAuth = !hasPassword && links.length <= 1;

  const visibleProviders = Array.from(
    new Set<OAuthProvider>([
      ...(providersQuery.data ?? []),
      ...links.map((item) => item.provider),
    ]),
  );

  const linkByProvider = new Map<OAuthProvider, OAuthLink>(
    links.map((item) => [item.provider, item]),
  );

  const providerName = (provider: OAuthProvider) =>
    t(`auth.sso.providers.${provider}`, { defaultValue: provider });

  return (
    <AppPage breadcrumb={[{ label: t("auth.account") }]}>
      <div className={styles.sections}>
        <section
          className={styles.profile}
          aria-label={t("auth.accountPage.sessionTitle")}
          data-testid="account-session-card"
        >
          <Avatar size={56} className={styles.avatar}>
            {initialsOf(user.displayName)}
          </Avatar>
          <div className={styles.identity}>
            <div className={styles.nameRow}>
              <h2 className={styles.name}>{user.displayName}</h2>
              <Tag color="success" className={styles.sessionTag}>
                {t("auth.accountPage.sessionActive")}
              </Tag>
            </div>
            <Descriptions
              column={{ xs: 1, sm: 1, md: 3 }}
              size="small"
              className={styles.facts}
            >
              <Descriptions.Item label={t("auth.accountPage.email")}>
                {user.email}
              </Descriptions.Item>
              <Descriptions.Item label={t("auth.invitation.role")}>
                {t(`roles.${user.role}.name`, { defaultValue: user.role })}
              </Descriptions.Item>
              <Descriptions.Item label={t("auth.invitation.organization")}>
                {user.roleChipOrganization}
              </Descriptions.Item>
            </Descriptions>
          </div>
          <Space wrap className={styles.profileActions}>
            <Button
              icon={<KeyOutlined />}
              className={styles.actionButton}
              onClick={() => void navigate("/account/password")}
            >
              {t("auth.change.title")}
            </Button>
            <Button
              danger
              icon={<LogoutOutlined />}
              className={styles.actionButton}
              data-testid="account-signout"
              onClick={signOut}
            >
              {t("topbar.signOut")}
            </Button>
          </Space>
        </section>

        <section className={styles.section} data-testid="account-links-card">
          <header className={styles.sectionHead}>
            <h3 className={styles.sectionTitle}>
              {t("auth.accountPage.linkedTitle")}
            </h3>
            <p className={styles.sectionNote}>
              {t("auth.accountPage.linkedNote")}
            </p>
          </header>
          {linkedBanner ? (
            <Alert
              type="success"
              showIcon
              style={{ marginBottom: 16 }}
              title={t("auth.accountPage.linkedSuccess", {
                provider: t(`auth.sso.providers.${linkedBanner}`, {
                  defaultValue: linkedBanner,
                }),
              })}
              data-testid="oauth-linked-alert"
            />
          ) : null}

          {actionError ? (
            <Alert
              type="error"
              showIcon
              style={{ marginBottom: 16 }}
              title={authErrorText(t, actionError)}
              data-testid="oauth-action-error"
            />
          ) : null}

          {linksQuery.isPending ? (
            <Skeleton active paragraph={{ rows: 2 }} />
          ) : linksQuery.isError ? (
            <Alert
              type="error"
              showIcon
              title={authErrorText(t, errorCode(linksQuery.error))}
              action={
                <Button size="small" onClick={() => void linksQuery.refetch()}>
                  {t("common.retry")}
                </Button>
              }
              data-testid="oauth-links-error"
            />
          ) : (
            <div className={styles.providerList}>
              {isLastAuth ? (
                <Alert
                  type="info"
                  showIcon
                  title={t("auth.accountPage.lastAuthNote")}
                  data-testid="last-auth-guard"
                />
              ) : null}

              {visibleProviders.length === 0 ? (
                <Typography.Text type="secondary">
                  {t("auth.accountPage.noProviders")}
                </Typography.Text>
              ) : (
                visibleProviders.map((provider) => {
                  const existing = linkByProvider.get(provider);
                  const displayProvider = providerName(provider);
                  return (
                    <div
                      key={provider}
                      className={styles.providerRow}
                      data-testid={`provider-row-${provider}`}
                    >
                      <div className={styles.providerInfo}>
                        <span className={styles.providerIcon}>
                          {PROVIDER_ICON[provider]}
                        </span>
                        <div className={styles.providerMeta}>
                          <div className={styles.providerTitle}>
                            <strong>{displayProvider}</strong>
                            <Tag color={existing ? "blue" : "default"}>
                              {existing
                                ? t("auth.accountPage.linkedBadge")
                                : t("auth.accountPage.notLinkedBadge")}
                            </Tag>
                          </div>
                          {existing ? (
                            <Typography.Text
                              type="secondary"
                              className={styles.providerDetail}
                            >
                              {existing.email}
                            </Typography.Text>
                          ) : null}
                        </div>
                      </div>
                      <div className={styles.providerAction}>
                        {existing ? (
                          <Button
                            danger
                            icon={<DisconnectOutlined />}
                            disabled={isLastAuth}
                            className={styles.actionButton}
                            aria-label={t("auth.accountPage.unlinkAria", {
                              provider: displayProvider,
                            })}
                            data-testid={`unlink-${provider}`}
                            onClick={() => {
                              setActionError(null);
                              setUnlinkTarget(existing);
                            }}
                          >
                            {t("auth.accountPage.unlink")}
                          </Button>
                        ) : (
                          <Button
                            icon={<LinkOutlined />}
                            loading={
                              linkMutation.isPending &&
                              linkMutation.variables === provider
                            }
                            className={styles.actionButton}
                            aria-label={t("auth.accountPage.linkAria", {
                              provider: displayProvider,
                            })}
                            data-testid={`link-${provider}`}
                            onClick={() => {
                              setActionError(null);
                              linkMutation.mutate(provider);
                            }}
                          >
                            {t("auth.accountPage.link")}
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </section>
      </div>

      <Modal
        open={Boolean(unlinkTarget)}
        title={t("auth.accountPage.unlinkConfirmTitle", {
          provider: unlinkTarget ? providerName(unlinkTarget.provider) : "",
        })}
        onCancel={() => setUnlinkTarget(null)}
        onOk={() => {
          if (unlinkTarget) unlinkMutation.mutate(unlinkTarget.provider);
        }}
        okText={t("auth.accountPage.unlinkConfirmOk")}
        cancelText={t("auth.accountPage.cancel")}
        okButtonProps={{
          danger: true,
          loading: unlinkMutation.isPending,
          "data-testid": "confirm-unlink",
        }}
      >
        <Typography.Paragraph>
          {t("auth.accountPage.unlinkConfirmBody", {
            provider: unlinkTarget ? providerName(unlinkTarget.provider) : "",
            email: unlinkTarget?.email ?? "",
          })}
        </Typography.Paragraph>
      </Modal>
    </AppPage>
  );
}

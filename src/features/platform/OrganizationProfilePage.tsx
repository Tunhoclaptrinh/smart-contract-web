import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Descriptions, Tag } from "antd";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ApiError } from "@scw/api-client";
import { PageContainer } from "@scw/ui";
import { withPermission, usePermission } from "@/shared/auth/Can";
import { Forbidden } from "@/shared/auth/Forbidden";
import { useCurrentUser } from "@/shared/auth/session";
import { AppPage } from "@/shared/layout/AppPage";
import { formatDateTime, formatNumber } from "@/shared/lib/format";
import { PageState } from "@/shared/ui/PageState";
import { Panel } from "@/shared/ui/Panel";
import { getOrganizationProfile } from "./organizationProfile.api";
import { useAccountCounts } from "./lib/useAccountCounts";
import styles from "./OrganizationProfilePage.module.css";

const KIND_COLOR = { BUYER: "blue", SUPPLIER: "green", INTERNAL: "purple" };

function OrganizationProfilePage() {
  const { t } = useTranslation("platform");
  const user = useCurrentUser();
  const canReadAccounts = usePermission("users:read");
  const organizationId = user.organizationId;
  const profile = useQuery({
    queryKey: ["resource", "organizations", "profile", user.id, organizationId],
    queryFn: ({ signal }) => getOrganizationProfile(organizationId, signal),
    enabled: Boolean(organizationId),
  });
  const organization =
    profile.data?.id === organizationId ? profile.data : undefined;
  const accountCount = useAccountCounts(
    Boolean(organization) && canReadAccounts,
  );
  const count = organization ? accountCount(organization.id) : undefined;
  const error = profile.error;

  // Only what identity stores for this organization; an empty field is left out. The kind is the
  // tag beside the name.
  const items = organization
    ? (
        [
          ["code", organization.code],
          ["email", organization.email],
          ["taxCode", organization.taxCode],
          ["address", organization.address],
          [
            "accounts",
            count === undefined ? null : (
              <Link to="/platform/users">{formatNumber(count)}</Link>
            ),
          ],
          [
            "updatedAt",
            organization.updatedAt
              ? formatDateTime(organization.updatedAt)
              : null,
          ],
        ] as [string, ReactNode][]
      ).filter(
        ([, value]) => value !== null && value !== undefined && value !== "",
      )
    : [];

  return (
    <AppPage
      active="platform"
      breadcrumb={[
        { label: t("title"), to: "/platform/organizations" },
        { label: t("organizationProfile.title") },
      ]}
    >
      <PageContainer>
        {!organizationId ? (
          <PageState
            kind="empty"
            title={t("organizationProfile.noOrganization")}
          />
        ) : profile.isPending ? (
          <PageState kind="loading" />
        ) : error instanceof ApiError && error.status === 403 ? (
          <Forbidden />
        ) : error instanceof ApiError && error.status === 404 ? (
          <PageState kind="notFound" />
        ) : profile.isError ? (
          <PageState kind="error" onRetry={() => void profile.refetch()} />
        ) : !organization ? (
          <PageState kind="notFound" />
        ) : (
          <Panel className={styles.panel}>
            <header className={styles.header}>
              <span className={styles.avatar} aria-hidden="true">
                {(organization.name ?? organization.id).slice(0, 1)}
              </span>
              <div className={styles.identity}>
                <h2 className={styles.name}>
                  {organization.name ?? organization.id}
                </h2>
                {organization.kind ? (
                  <Tag color={KIND_COLOR[organization.kind]}>
                    {t(`options.kind.${organization.kind}`)}
                  </Tag>
                ) : null}
              </div>
            </header>
            <Descriptions
              bordered
              size="middle"
              column={{ xs: 1, sm: 1, md: 2 }}
              items={items.map(([key, value]) => ({
                key,
                label: t(`fields.${key}`),
                children: value,
              }))}
            />
          </Panel>
        )}
      </PageContainer>
    </AppPage>
  );
}

export default withPermission(OrganizationProfilePage, "organizations:read");

import { useQuery } from "@tanstack/react-query";
import { Descriptions } from "antd";
import { useTranslation } from "react-i18next";
import { ApiError } from "@scw/api-client";
import { PageContainer } from "@scw/ui";
import { withPermission, usePermission } from "@/shared/auth/Can";
import { Forbidden } from "@/shared/auth/Forbidden";
import { useCurrentUser } from "@/shared/auth/session";
import { AppPage } from "@/shared/layout/AppPage";
import { formatDateTime, formatNumber } from "@/shared/lib/format";
import { PageState } from "@/shared/ui/PageState";
import { getOrganizationProfile } from "./organizationProfile.api";
import { useAccountCounts } from "./lib/useAccountCounts";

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

  return (
    <AppPage
      active="platform"
      breadcrumb={[{ label: t("organizationProfile.title") }]}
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
          <Descriptions bordered size="small" column={{ xs: 1, sm: 2, md: 2 }}>
            {organization.name ? (
              <Descriptions.Item label={t("fields.name")}>
                {organization.name}
              </Descriptions.Item>
            ) : null}
            {organization.kind ? (
              <Descriptions.Item label={t("fields.kind")}>
                {t(`options.kind.${organization.kind}`)}
              </Descriptions.Item>
            ) : null}
            {count !== undefined ? (
              <Descriptions.Item label={t("fields.accounts")}>
                {formatNumber(count)}
              </Descriptions.Item>
            ) : null}
            {organization.updatedAt ? (
              <Descriptions.Item label={t("fields.updatedAt")}>
                {formatDateTime(organization.updatedAt)}
              </Descriptions.Item>
            ) : null}
          </Descriptions>
        )}
      </PageContainer>
    </AppPage>
  );
}

export default withPermission(OrganizationProfilePage, "organizations:read");

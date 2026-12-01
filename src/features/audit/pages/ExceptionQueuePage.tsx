import { Alert } from "antd";
import { DataTable, PageContainer } from "@scw/ui";
import { useTranslation } from "react-i18next";
import { withPermission } from "@/shared/auth/Can";
import { AppPage } from "@/shared/layout/AppPage";

// Execution currently exposes write endpoints only. Keep the old table and tabs ready for the read endpoint.
function ExceptionQueuePage() {
  const { t } = useTranslation("audit");
  return (
    <AppPage active="audit" breadcrumb={[{ label: t("exceptions.title") }]}>
      <PageContainer>
        <Alert
          type="info"
          showIcon
          title={t("exceptions.unavailable")}
          data-testid="exceptions-unavailable"
        />
        <DataTable
          mobileCards
          hideCard
          data={[]}
          pagination={false}
          searchable={false}
          emptyText={t("exceptions.noApiData")}
          columns={["milestone", "reason", "events", "requests", "amount"].map(
            (key) => ({ key, title: t("exceptions.columns." + key) }),
          )}
          tabs={[
            { key: "ALL", label: t("filters.all") },
            ...["OPEN", "PROPOSED", "DECIDED"].map((key) => ({
              key,
              label: t("exceptions.tiles." + key),
            })),
          ]}
          activeTab="ALL"
        />
      </PageContainer>
    </AppPage>
  );
}
export default withPermission(ExceptionQueuePage, "exceptions:read");

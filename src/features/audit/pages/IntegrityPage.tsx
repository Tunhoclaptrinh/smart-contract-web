import { Alert, Button, Descriptions, Row, Space, Tag, Col } from "antd";
import { ReloadOutlined } from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { BaseCard, PageContainer } from "@scw/ui";
import { withPermission, usePermission } from "@/shared/auth/Can";
import { AppPage } from "@/shared/layout/AppPage";
import { PageState } from "@/shared/ui/PageState";
import { AnchorPanel } from "../components/AnchorPanel";
import { auditApi } from "../api";
import { CodeValue } from "../audit-ui";

function IntegrityPage() {
  const { t } = useTranslation("audit");
  const canReadAnchors = usePermission("anchors:read");
  const report = useQuery({
    queryKey: ["audit", "verify"],
    queryFn: auditApi.verify,
  });
  return (
    <AppPage
      active="audit"
      breadcrumb={[{ label: t("integrity.title") }]}
      extra={
        <Button
          icon={<ReloadOutlined aria-hidden />}
          loading={report.isFetching}
          onClick={() => void report.refetch()}
          data-testid="integrity-rerun"
        >
          {t("integrity.rerun")}
        </Button>
      }
    >
      <PageContainer>
        {report.isPending && <PageState kind="loading" />}
        {report.isError && (
          <PageState kind="error" onRetry={() => void report.refetch()} />
        )}
        {report.data && (
          <Space
            orientation="vertical"
            size="middle"
            style={{ width: "100%" }}
            data-testid="integrity-chains"
          >
            {report.data.chains.some((chain) => !chain.ok) && (
              <Alert type="warning" showIcon title={t("integrity.broken")} />
            )}
            <Row gutter={[12, 12]}>
              {report.data.chains.map((chain) => (
                <Col xs={24} lg={12} key={chain.source}>
                  <BaseCard title={chain.source}>
                    <Descriptions
                      column={1}
                      size="small"
                      items={[
                        {
                          key: "state",
                          label: t("tv6.status"),
                          children: (
                            <Tag
                              color={
                                !chain.ok
                                  ? "error"
                                  : chain.sealed > 0
                                    ? "success"
                                    : undefined
                              }
                            >
                              {t(
                                !chain.ok
                                  ? "tv6.broken"
                                  : chain.sealed > 0
                                    ? "tv6.valid"
                                    : "tv6.unknown",
                              )}
                            </Tag>
                          ),
                        },
                        {
                          key: "sealed",
                          label: t("integrity.chain.sealed"),
                          children: chain.sealed,
                        },
                        {
                          key: "unsealed",
                          label: t("integrity.chain.unsealed"),
                          children: chain.unsealed ?? "?",
                        },
                        {
                          key: "head",
                          label: t("integrity.chain.head"),
                          children: <CodeValue value={chain.head?.hash} />,
                        },
                        {
                          key: "anchor",
                          label: t("tv6.anchor"),
                          children: chain.anchor
                            ? t("tv6.anchorStatus." + chain.anchor)
                            : "?",
                        },
                        ...(chain.firstBroken
                          ? [
                              {
                                key: "broken",
                                label: t("integrity.chain.firstBroken"),
                                children: `#${chain.firstBroken.seq} ? ${t("integrity.chain.problems." + chain.firstBroken.problem, { defaultValue: t("integrity.broken") })}`,
                              },
                            ]
                          : []),
                      ]}
                    />
                  </BaseCard>
                </Col>
              ))}
            </Row>
          </Space>
        )}
        {canReadAnchors && <AnchorPanel />}
      </PageContainer>
    </AppPage>
  );
}
export default withPermission(IntegrityPage, "audit-entries:verify");

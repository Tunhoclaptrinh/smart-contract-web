import {
  Alert,
  Button,
  Collapse,
  Descriptions,
  Row,
  Space,
  Tag,
  Col,
} from "antd";
import { ReloadOutlined } from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { BaseCard, PageContainer } from "@scw/ui";
import { withPermission, usePermission } from "@/shared/auth/Can";
import { AppPage } from "@/shared/layout/AppPage";
import { PageState } from "@/shared/ui/PageState";
import { AnchorPanel } from "../components/AnchorPanel";
import { AuditHash } from "../components/AuditHash";
import { auditApi, type Chain } from "../api";
import styles from "../Audit.module.css";

function signaturePending(chain: Chain) {
  return (
    !chain.ok &&
    chain.attestation === "UNAVAILABLE" &&
    chain.anchor === "MATCH" &&
    !chain.firstBroken
  );
}

const signatureColors = {
  VERIFIED: "success",
  INVALID: "error",
  UNAVAILABLE: "warning",
  UNSIGNED: "default",
} as const;

function IntegrityPage() {
  const { t } = useTranslation("audit");
  const canReadAnchors = usePermission("anchors:read");
  const report = useQuery({
    queryKey: ["audit", "verify"],
    queryFn: auditApi.verify,
  });
  const chains = report.data?.chains ?? [];
  const pending = chains.filter(signaturePending).length;
  const broken = chains.filter((chain) => !chain.ok).length - pending;
  const valid = chains.filter((chain) => chain.ok && chain.sealed > 0).length;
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
            <div className={styles.chainHeader}>
              <Tag color="success">
                {t("tv6.workspace.validCount", { count: valid })}
              </Tag>
              <Tag color={broken ? "error" : undefined}>
                {t("tv6.workspace.brokenCount", { count: broken })}
              </Tag>
              {pending > 0 && (
                <Tag color="warning">
                  {t("integrity.attestation.pendingCount", { count: pending })}
                </Tag>
              )}
              <Tag>
                {t("tv6.workspace.emptyCount", {
                  count: chains.length - valid - broken - pending,
                })}
              </Tag>
            </div>
            {broken > 0 && (
              <Alert type="warning" showIcon title={t("integrity.broken")} />
            )}
            <Row gutter={[12, 12]}>
              {chains.map((chain) => (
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
                                signaturePending(chain)
                                  ? "warning"
                                  : !chain.ok
                                    ? "error"
                                    : chain.sealed > 0
                                      ? "success"
                                      : undefined
                              }
                            >
                              {t(
                                signaturePending(chain)
                                  ? "integrity.attestation.pending"
                                  : !chain.ok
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
                          key: "anchor",
                          label: t("tv6.anchor"),
                          children: chain.anchor
                            ? t("tv6.anchorStatus." + chain.anchor)
                            : "?",
                        },
                        {
                          key: "attestation",
                          label: t("integrity.attestation.title"),
                          children: chain.attestation ? (
                            <Tag color={signatureColors[chain.attestation]}>
                              {t("integrity.attestation." + chain.attestation)}
                            </Tag>
                          ) : (
                            t("integrity.attestation.none")
                          ),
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
                    <Collapse
                      size="small"
                      items={[
                        {
                          key: "head",
                          label: t("tv6.workspace.chainMetadata"),
                          children: (
                            <Descriptions
                              column={1}
                              size="small"
                              items={[
                                {
                                  key: "seq",
                                  label: t("tv6.sequence"),
                                  children: chain.head?.seq ?? "—",
                                },
                                {
                                  key: "head",
                                  label: t("integrity.chain.head"),
                                  children: chain.head ? (
                                    <AuditHash
                                      value={chain.head.hash}
                                      kind="head"
                                      source={chain.source}
                                      sequence={chain.head.seq}
                                    />
                                  ) : (
                                    "—"
                                  ),
                                },
                              ]}
                            />
                          ),
                        },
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

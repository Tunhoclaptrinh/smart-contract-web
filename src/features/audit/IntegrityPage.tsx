import { Alert, Button, Tag } from "antd";
import { useState } from "react";
import { EyeOutlined } from "@ant-design/icons";
import { KeyFigures } from "@/shared/ui/SidePanel";
import { formatDateTime } from "@/shared/lib/format";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { auditApi, type Chain } from "./api";
import {
  AuditTable,
  CodeValue,
  DetailDrawer,
  forAuditRoles,
  Result,
  Screen,
} from "./audit-ui";

export function chainStatus(chain: Chain) {
  if (!chain.ok) return "broken";
  return chain.sealed === 0 ? "unknown" : "valid";
}

function IntegrityPage() {
  const { t } = useTranslation("audit");
  const [selected, setSelected] = useState<Chain["source"] | null>(null);
  const report = useQuery({
    queryKey: ["audit", "verify"],
    queryFn: auditApi.verify,
  });
  const chains = report.data?.chains ?? [];
  const valid = chains.filter((chain) => chainStatus(chain) === "valid").length;
  const broken = chains.filter(
    (chain) => chainStatus(chain) === "broken",
  ).length;
  const detail = chains.find((chain) => chain.source === selected);
  const problem = (chain: Chain) =>
    chain.firstBroken
      ? t(`integrity.chain.problems.${chain.firstBroken.problem}`, {
          defaultValue: chain.firstBroken.problem,
        })
      : "—";
  return (
    <Screen
      title={t("tv6.integrity")}
      refresh={() => void report.refetch()}
      refreshing={report.isFetching && !report.isPending}
    >
      <Result
        pending={report.isPending}
        failed={report.isError}
        retry={() => void report.refetch()}
      >
        {report.data && (
          <KeyFigures
            minItemWidth={150}
            items={[
              {
                key: "valid",
                label: t("tv6.validChains"),
                value: valid,
                tone: "success",
              },
              {
                key: "broken",
                label: t("tv6.brokenChains"),
                value: broken,
                tone: broken ? "danger" : undefined,
              },
              {
                key: "empty",
                label: t("tv6.emptyChains"),
                value: chains.length - valid - broken,
              },
            ]}
          />
        )}
        {broken > 0 && (
          <Alert type="warning" showIcon title={t("tv6.inspectBroken")} />
        )}
        <AuditTable<Chain>
          rowKey="source"
          dataSource={chains}
          pagination={false}
          columns={[
            { title: t("tv6.source"), dataIndex: "source" },
            {
              title: t("tv6.status"),
              key: "status",
              render: (_, chain) => (
                <Tag
                  color={
                    chain.ok ? (chain.sealed ? "success" : "default") : "error"
                  }
                >
                  {t("tv6." + chainStatus(chain))}
                </Tag>
              ),
            },
            { title: t("tv6.sealed"), dataIndex: "sealed", align: "right" },
            {
              title: t("tv6.anchor"),
              key: "anchor",
              render: (_, chain) =>
                chain.anchor ? t("tv6.anchorStatus." + chain.anchor) : "—",
            },
            {
              title: t("tv6.problem"),
              key: "problem",
              render: (_, chain) => problem(chain),
            },
          ]}
          showActions
          customActions={(chain) => (
            <Button
              type="link"
              icon={<EyeOutlined aria-hidden />}
              onClick={() => setSelected(chain.source)}
            >
              {t("detail.view")}
            </Button>
          )}
        />
        {report.data && (
          <small>
            {t("lite.checkedAt", {
              time: formatDateTime(new Date(report.dataUpdatedAt)),
            })}
          </small>
        )}
      </Result>
      <DetailDrawer
        title={t("tv6.chainDetails")}
        onClose={() => setSelected(null)}
        items={
          detail
            ? [
                { key: "source", label: t("tv6.source"), value: detail.source },
                {
                  key: "headSeq",
                  label: t("tv6.sequence"),
                  value: detail.head?.seq ?? "—",
                },
                {
                  key: "head",
                  label: t("tv6.head"),
                  value: <CodeValue value={detail.head?.hash} />,
                },
                {
                  key: "problem",
                  label: t("tv6.problem"),
                  value: detail.firstBroken
                    ? `${detail.firstBroken.seq} · ${problem(detail)}`
                    : "—",
                },
              ]
            : null
        }
      />
    </Screen>
  );
}
export default forAuditRoles(["AUDITOR"], IntegrityPage);

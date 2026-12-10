import { Button, Card } from "antd";
import { ReloadOutlined } from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { formatDateTime } from "@/shared/lib/format";
import { PageState } from "@/shared/ui/PageState";
import { auditApi, type Anchor } from "../api";
import { AuditTable } from "../audit-ui";
import { AuditHash } from "./AuditHash";

/** Recorded chain heads from the audit service. */
export function AnchorPanel() {
  const { t } = useTranslation("audit");
  const anchors = useQuery({
    queryKey: ["audit", "anchors"],
    queryFn: auditApi.anchors,
  });
  const heads = anchors.data?.items.flatMap((anchor: Anchor) =>
    anchor.heads.map((head) => ({
      ...head,
      id: anchor.id + ":" + head.source,
      createdAt: anchor.createdAt,
    })),
  );
  return (
    <Card
      title={t("tv6.anchorList")}
      extra={
        <Button
          icon={<ReloadOutlined aria-hidden />}
          loading={anchors.isFetching}
          onClick={() => void anchors.refetch()}
        >
          {t("tv6.refresh")}
        </Button>
      }
    >
      {anchors.isPending ? (
        <PageState kind="loading" />
      ) : anchors.isError ? (
        <PageState kind="error" onRetry={() => void anchors.refetch()} />
      ) : (
        <AuditTable
          rowKey="id"
          dataSource={heads}
          pagination={false}
          columns={[
            { title: t("tv6.source"), dataIndex: "source" },
            { title: t("tv6.sequence"), dataIndex: "seq" },
            {
              title: t("tv6.head"),
              dataIndex: "hash",
              render: (hash: string, head) => (
                <AuditHash
                  value={hash}
                  kind="anchor"
                  source={head.source}
                  sequence={head.seq}
                  compact
                />
              ),
            },
            {
              title: t("tv6.time"),
              dataIndex: "createdAt",
              render: (createdAt: string) => formatDateTime(createdAt),
            },
          ]}
        />
      )}
    </Card>
  );
}

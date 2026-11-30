import { Card, Col, Row, Statistic } from "antd";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { useSession } from "@/shared/auth/session";
import { auditApi } from "./api";
import { Result, Screen } from "./audit-ui";

export default function DashboardPage() {
  const { t } = useTranslation("audit");
  const { user } = useSession();
  const stats = useQuery({
    queryKey: ["audit", "overview", user?.id],
    queryFn: auditApi.overview,
  });
  return (
    <Screen title={t("tv6.overview")} refresh={() => void stats.refetch()}>
      <Result pending={stats.isPending} failed={stats.isError}>
        {stats.data && (
          <Row gutter={[16, 16]}>
            {(
              [
                [
                  "unread",
                  stats.data.unreadNotifications,
                  "/audit/notifications",
                ],
                ["entries", stats.data.auditEntries, "/audit/entries"],
                ["dlq", stats.data.deadLetters, "/audit/dlq"],
              ] as const
            ).map(
              ([label, value, path]) =>
                value !== null && (
                  <Col xs={24} md={8} key={label}>
                    <Card>
                      <Statistic
                        title={<Link to={path}>{t("tv6." + label)}</Link>}
                        value={value}
                      />
                    </Card>
                  </Col>
                ),
            )}
          </Row>
        )}
      </Result>
    </Screen>
  );
}

import {
  AuditOutlined,
  BellOutlined,
  SafetyCertificateOutlined,
  WarningOutlined,
} from "@ant-design/icons";
import { StatisticsCard } from "@scw/ui";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { useSession } from "@/shared/auth/session";
import { formatNumber } from "@/shared/lib/format";
import { auditApi } from "./api";
import { Result, Screen } from "./audit-ui";

export default function DashboardPage() {
  const { t } = useTranslation("audit");
  const { user } = useSession();
  const stats = useQuery({
    queryKey: ["audit", "overview", user?.id],
    queryFn: auditApi.overview,
  });
  const counters = stats.data && [
    {
      key: "unread",
      value: stats.data.unreadNotifications,
      to: "/audit/notifications",
      icon: <BellOutlined />,
    },
    {
      key: "entries",
      value: stats.data.auditEntries,
      to: "/audit/entries",
      icon: <AuditOutlined />,
    },
    {
      key: "dlq",
      value: stats.data.deadLetters,
      to: "/audit/dlq",
      icon: <WarningOutlined />,
    },
  ];
  return (
    <Screen
      title={t("tv6.overview")}
      refresh={() => void stats.refetch()}
      refreshing={stats.isFetching && !stats.isPending}
    >
      <Result
        pending={stats.isPending}
        failed={stats.isError}
        retry={() => void stats.refetch()}
      >
        {counters && (
          <StatisticsCard
            hideCard
            variant="stacked"
            statShadow={false}
            minItemWidth={210}
            data={counters.flatMap(({ key, value, to, icon }) =>
              value === null
                ? []
                : [
                    {
                      key,
                      title: <Link to={to}>{t(`tv6.${key}`)}</Link>,
                      value: formatNumber(value),
                      icon,
                    },
                  ],
            )}
          />
        )}
        {user?.role === "AUDITOR" && (
          <Link to="/audit/integrity">
            <SafetyCertificateOutlined aria-hidden /> {t("tv6.integrity")}
          </Link>
        )}
      </Result>
    </Screen>
  );
}

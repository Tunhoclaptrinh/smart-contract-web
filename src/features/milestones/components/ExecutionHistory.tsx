import { Timeline, Typography } from "antd";
import { useTranslation } from "react-i18next";
import { formatDateTime } from "@/shared/lib/format";
import { SideSection } from "@/shared/ui/SidePanel";
import type { MilestoneHistoryEntry } from "../api";

export function ExecutionHistory({
  entries,
}: {
  entries: MilestoneHistoryEntry[];
}) {
  const { t } = useTranslation("execution");
  return (
    <SideSection title={t("history")}>
      {entries.length ? (
        <Timeline
          items={entries.map(({ id, kind, at, note }) => ({
            key: id,
            content: (
              <>
                <strong>{t(`historyKind.${kind}`)}</strong>
                <div>{formatDateTime(at)}</div>
                {note && <p>{note}</p>}
              </>
            ),
          }))}
        />
      ) : (
        <Typography.Text type="secondary">{t("noHistory")}</Typography.Text>
      )}
    </SideSection>
  );
}

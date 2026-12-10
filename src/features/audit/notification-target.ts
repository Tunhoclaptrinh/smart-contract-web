import type { NotificationRecord } from "@/shared/api/notifications.api";
import i18n from "@/i18n";
import { platform } from "@/shared/api/platform";
import { routeAllowed } from "@/shared/layout/navConfig";

export const notificationTitleKey = (type: string) =>
  `tv6.eventNames.${type.toLowerCase().replaceAll(".", "_")}`;

export function notificationContractCode(item: NotificationRecord) {
  // Business contract numbers are useful to readers. Event, session and resource IDs are internal.
  return /^([A-Z0-9]+-\d{4}-\d+)(?::\d+)?$/.exec(item.subject.id)?.[1];
}

export const notificationPresentation = {
  describe: (item: NotificationRecord) => ({
    title: i18n.t(`audit:${notificationTitleKey(item.type)}`, {
      defaultValue: i18n.t("audit:tv6.notificationUpdate"),
    }),
    subject: notificationContractCode(item),
  }),
  target: notificationTarget,
};

export async function notificationTarget(
  item: NotificationRecord,
  permissions: readonly string[],
) {
  const allowed = (path: string) => routeAllowed(path, permissions);
  const { resource, id } = item.subject;
  const key = encodeURIComponent(id);
  const type = item.type.toLowerCase().replaceAll("_", ".");
  const fallback = allowed("/tasks") ? "/tasks" : "/audit/notifications";
  switch (resource) {
    case "signing": {
      if (!allowed("/signing")) return fallback;
      try {
        // Audit stores the session ID here, while the signing screen is keyed by contract ID.
        const session = await platform.get<{ contractId: string }>(
          `/signing-sessions/${key}`,
        );
        return `/contracts/${encodeURIComponent(session.contractId)}/signing`;
      } catch {
        return "/signing";
      }
    }
    case "contract-drafts":
    case "contract":
    case "contracts": {
      const contract = `/contracts/${key}`;
      const signing = `${contract}/signing`;
      const execution = `/execution/contracts/${key}`;
      if (type === "contract.agreed" && allowed(signing)) return signing;
      if (type === "contract.activated" && allowed(execution)) return execution;
      return allowed(contract) ? contract : fallback;
    }
    case "milestone":
    case "milestones": {
      const match = /^(.+):([1-9]\d*)$/.exec(id);
      if (match) {
        const section = type.startsWith("dispute.") ? "dispute" : "decision";
        const path = `/contracts/${encodeURIComponent(match[1])}/milestones/${match[2]}/${section}`;
        if (allowed(path)) return path;
      }
      const path = `/submissions/${key}`;
      return allowed(path) ? path : fallback;
    }
    case "evaluations": {
      if (!permissions.includes("engine:read")) return fallback;
      try {
        const evaluation = await platform.get<{ milestoneId: string }>(
          `/evaluations/${key}`,
        );
        const path = `/submissions/${encodeURIComponent(evaluation.milestoneId)}`;
        return allowed(path) ? path : fallback;
      } catch {
        return fallback;
      }
    }
    case "payment-orders":
      return allowed("/approvals")
        ? `/approvals?${new URLSearchParams({ order: id })}`
        : fallback;
    default:
      return fallback;
  }
}

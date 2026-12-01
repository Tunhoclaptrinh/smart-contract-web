import { useCallback, useEffect, useMemo, useRef } from "react";
import { App } from "antd";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import type { ActivityEntry, TaskRow } from "@scw/contracts";
import { listActivity } from "../api/domain";
import {
  listNotifications,
  markNotificationRead,
  type NotificationRecord,
} from "../api/notifications.api";
import { listPendingTasks } from "../api/tasks.api";
import { routeAllowed } from "./navConfig";

/** Poll intervals (ms); TanStack Query also refetches when the window regains focus. */
const TASKS_EVERY_MS = 30_000;
const NOTIFICATIONS_EVERY_MS = 30_000;
const UPDATES_EVERY_MS = 60_000;
const UPDATES_LIMIT = 30;

export interface Notifications {
  /** Open actionable tasks (MINE) of the user from GET /tasks. */
  tasks: TaskRow[];
  tasksLoading: boolean;
  /** User's in-app notifications from GET /notifications. */
  notifications: NotificationRecord[];
  notificationsLoading: boolean;
  /** Recent audit activity entries from GET /audit-entries (audit-entries:read only). */
  updates: ActivityEntry[];
  updatesLoading: boolean;
  /** Ids of unread notifications (readAt === null). */
  unread: ReadonlySet<string>;
  /** Pending MINE tasks count for the sidebar badge. */
  badge: number;
  hasUnread: boolean;
  markNotificationRead: (id: string) => void;
  markAllRead: () => void;
  canTasks: boolean;
  canNotifications: boolean;
  canUpdates: boolean;
}

/**
 * Coordinates top-bar task inbox, in-app notifications, and (when permitted) audit activity.
 * Polling runs via TanStack Query (`refetchInterval` + `refetchOnWindowFocus`) while signed in,
 * and stops automatically when `user.id` is empty.
 */
export function useNotifications(user: {
  id: string;
  permissions: readonly string[];
}): Notifications {
  const { t } = useTranslation("common");
  const { t: td } = useTranslation("domain");
  const { notification } = App.useApp();
  const navigate = useNavigate();
  const cache = useQueryClient();

  const signedIn = Boolean(user.id);
  const canTasks = signedIn && routeAllowed("/tasks", user.permissions);
  const canNotifications = signedIn;
  const canUpdates =
    signedIn && routeAllowed("/activity-log", user.permissions);

  const tasks = useQuery({
    queryKey: ["pending-tasks", user.id],
    queryFn: listPendingTasks,
    enabled: canTasks,
    refetchInterval: TASKS_EVERY_MS,
    refetchOnWindowFocus: true,
  });

  const notificationsKey = useMemo(
    () => ["notifications", user.id] as const,
    [user.id],
  );
  const inbox = useQuery({
    queryKey: notificationsKey,
    queryFn: () => listNotifications(1, UPDATES_LIMIT),
    enabled: canNotifications,
    refetchInterval: NOTIFICATIONS_EVERY_MS,
    refetchOnWindowFocus: true,
    select: (page) => page.items,
  });

  const updates = useQuery({
    queryKey: ["notification-updates", user.id],
    queryFn: () => listActivity({ page: 1, limit: UPDATES_LIMIT }),
    enabled: canUpdates,
    refetchInterval: UPDATES_EVERY_MS,
    refetchOnWindowFocus: true,
    select: (page) => page.items,
  });

  const readMutation = useMutation({
    mutationFn: markNotificationRead,
    onSuccess: (updated) => {
      cache.setQueryData<{ items: NotificationRecord[] }>(
        notificationsKey,
        (old) =>
          old
            ? {
                ...old,
                items: old.items.map((item) =>
                  item.id === updated.id ? updated : item,
                ),
              }
            : old,
      );
      void cache.invalidateQueries({ queryKey: notificationsKey });
    },
  });

  const notificationList = inbox.data ?? [];
  const unread = useMemo(
    () =>
      new Set(
        notificationList
          .filter((entry) => entry.readAt === null)
          .map((entry) => entry.id),
      ),
    [notificationList],
  );

  const { mutateAsync: markOneAsync } = readMutation;
  const markOneRead = useCallback(
    (id: string) => {
      if (unread.has(id)) void markOneAsync(id);
    },
    [unread, markOneAsync],
  );

  const markAllRead = useCallback(() => {
    const ids = [...unread];
    if (ids.length) void Promise.allSettled(ids.map((id) => markOneAsync(id)));
  }, [unread, markOneAsync]);

  // A notice for each refresh that brings new tasks (not for the first load).
  const known = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!tasks.data) return;
    const ids = new Set(tasks.data.map((task) => task.id));
    const before = known.current;
    known.current = ids;
    if (!before) return;
    const fresh = tasks.data.filter((task) => !before.has(task.id));
    if (!fresh.length) return;
    const first = fresh[0];
    notification.info({
      key: "new-tasks",
      title: t("notifications.newTasks", { count: fresh.length }),
      description: [
        td(`taskKind.${first.kind}`, { defaultValue: first.kind }),
        first.sequence
          ? `${first.contractId} · ${td("milestoneNo", { no: first.sequence })}`
          : first.contractId,
      ].join(" · "),
      placement: "bottomRight",
      duration: 8,
      onClick: () => {
        notification.destroy("new-tasks");
        navigate(fresh.length > 1 ? "/tasks" : first.href);
      },
      style: { cursor: "pointer" },
    });
  }, [tasks.data, notification, navigate, t, td]);

  const taskList = tasks.data ?? [];
  return {
    tasks: taskList,
    tasksLoading: canTasks && tasks.isPending,
    notifications: notificationList,
    notificationsLoading: canNotifications && inbox.isPending,
    updates: updates.data ?? [],
    updatesLoading: canUpdates && updates.isPending,
    unread,
    badge: taskList.length,
    hasUnread: unread.size > 0,
    markNotificationRead: markOneRead,
    markAllRead,
    canTasks,
    canNotifications,
    canUpdates,
  };
}

import { platform } from "./platform";

export interface NotificationRecord {
  id: string;
  type: string;
  subject: { resource: string; id: string };
  createdAt: string;
  readAt: string | null;
}

export interface NotificationPage {
  items: NotificationRecord[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

/** Signed-in user's notifications from the audit service (newest first). */
export const listNotifications = (page = 1, limit = 20) =>
  platform.get<NotificationPage>(
    `/notifications?${new URLSearchParams({
      page: String(page),
      limit: String(limit),
    })}`,
  );

/** Marks one notification as read; repeating keeps the original readAt timestamp. */
export const markNotificationRead = (id: string) =>
  platform.patch<NotificationRecord>(
    `/notifications/${encodeURIComponent(id)}/read`,
    undefined,
  );

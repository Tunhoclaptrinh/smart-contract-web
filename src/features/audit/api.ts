import { platform } from "@/shared/api/platform";

export const sources = [
  "identity",
  "contract",
  "signing",
  "execution",
  "decision",
  "payment",
  "audit",
] as const;
export type Source = (typeof sources)[number];
export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
export interface Entry {
  id: string;
  source: Source;
  seq: number;
  action: string;
  resource: string;
  recordId: string;
  createdAt: string;
  hash: string;
}
export interface Chain {
  source: Source;
  ok: boolean;
  sealed: number;
  head: { seq: number; hash: string } | null;
  firstBroken: { seq: number; problem: string } | null;
  anchor: string | null;
}
export interface Notification {
  id: string;
  type: string;
  subject: { resource: string; id: string };
  createdAt: string;
  readAt: string | null;
}
export interface DeadLetter {
  id: string;
  queue: string;
  eventType: string | null;
  attempts: number;
  parkedAt: string | null;
  replayable: boolean;
}
export interface Overview {
  unreadNotifications: number;
  auditEntries: number | null;
  deadLetters: number | null;
}

export const auditApi = {
  list: (page: number, source?: Source) =>
    platform.get<Page<Entry>>(
      "/audit-entries?" +
        new URLSearchParams({
          page: String(page),
          ...(source ? { source } : {}),
        }),
    ),
  verify: () => platform.get<{ chains: Chain[] }>("/audit/verify"),
  overview: () => platform.get<Overview>("/audit/overview"),
  notifications: (page: number) =>
    platform.get<Page<Notification>>("/notifications?page=" + page),
  read: (id: string) =>
    platform.patch<Notification>(
      "/notifications/" + encodeURIComponent(id) + "/read",
      undefined,
    ),
  deadLetters: (page: number) =>
    platform.get<Page<DeadLetter> & { truncated?: boolean }>(
      "/dlq?page=" + page,
    ),
  replay: (id: string) =>
    platform.post<{ id: string; queue: string }>(
      "/dlq/" + encodeURIComponent(id) + "/replay",
      undefined,
    ),
};

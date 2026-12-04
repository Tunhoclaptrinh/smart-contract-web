import { platform } from "@/shared/api/platform";
import {
  listNotifications,
  markNotificationRead,
} from "@/shared/api/notifications.api";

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
  eventSource?: Source;
  seq: number;
  action: string;
  resource: string;
  recordId: string;
  createdAt: string;
  hash: string;
  prevHash: string;
  requestId: string | null;
}
export interface Chain {
  source: Source;
  ok: boolean;
  sealed: number;
  unsealed?: number;
  head: { seq: number; hash: string } | null;
  firstBroken: { seq: number; problem: string } | null;
  anchor: string | null;
}

export interface Anchor {
  id: string;
  createdAt: string;
  heads: { source: Source; seq: number; hash: string; merkleRoot: string }[];
}
export interface DeadLetter {
  id: string;
  queue: string;
  eventType: string | null;
  eventId: string | null;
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
  exportEntries: (source?: Source) =>
    platform.download(
      "/audit-entries/export" +
        (source ? `?${new URLSearchParams({ source })}` : ""),
    ),
  list: (page: number, source?: Source, limit?: number) =>
    platform.get<Page<Entry>>(
      "/audit-entries?" +
        new URLSearchParams({
          page: String(page),
          ...(source ? { source } : {}),
          ...(limit ? { limit: String(limit) } : {}),
        }),
    ),
  verify: () => platform.get<{ chains: Chain[] }>("/audit/verify"),
  anchors: () => platform.get<Page<Anchor>>("/audit/anchors?limit=10"),
  overview: () => platform.get<Overview>("/audit/overview"),
  notifications: listNotifications,
  read: markNotificationRead,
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

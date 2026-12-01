import { platform } from "@/shared/api/platform";

export interface Dispute {
  id: string;
  note: string;
  openedAt: string;
  status: "OPEN" | "RESOLVED";
  history: {
    kind: "DISPUTE_RESOLVED" | "REQUEST_INFO";
    note: string;
    at: string;
  }[];
}

export const listDisputes = (milestoneId: string, signal?: AbortSignal) =>
  platform.get<Dispute[]>(
    `/milestones/${encodeURIComponent(milestoneId)}/disputes`,
    signal,
  );

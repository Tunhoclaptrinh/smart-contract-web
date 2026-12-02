import type { Dashboard } from "../api";
import { summarize } from "../api";
export const contract = {
  id: "c-1",
  code: "HD-1",
  title: "Service",
  valueVnd: "9007199254740993",
  buyer: { name: "Buyer" },
  supplier: { name: "Supplier" },
  lifecycle: "ACTIVE" as const,
};
export const milestone = {
  id: "m-1",
  contractId: "c-1",
  sequence: 1,
  name: "Delivery",
  status: "WAITING_EVIDENCE",
  dueDate: "2026-11-01",
  plannedVnd: "9007199254740993",
  pending: [],
};
export function overviewFixture(): Dashboard {
  return {
    today: "2026-12-02",
    generatedAt: "2026-12-02T00:00:00Z",
    unread: 0,
    notifications: [],
    execution: {
      ...summarize([contract], [milestone], "2026-12-02"),
      records: [contract],
      milestoneRecords: [milestone],
      capped: false,
    },
  };
}

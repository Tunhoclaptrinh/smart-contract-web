import { describe, expect, it } from "vitest";
import type { Milestone } from "../api";
import type { Evaluation } from "../types";
import { demoPaymentReadiness } from "./workflowDemo";

const approvedMilestone: Milestone = {
  id: "example:2",
  contractId: "example",
  sequence: 2,
  name: "Delivery",
  status: "PENDING_EVALUATION",
  dueDate: null,
  plannedVnd: "400000000",
  pending: [
    {
      key: "EVENT:DELIVERY",
      kind: "EVIDENCE",
      state: "DONE",
      side: "SUPPLIER",
      subject: "DELIVERY",
    },
    {
      key: "APPROVAL:CONTRACT_OWNER",
      kind: "APPROVAL",
      state: "DONE",
      side: "BUYER",
      subject: "CONTRACT_OWNER",
    },
  ],
};

describe("local payment demo", () => {
  it("uses completed execution conditions to allow simulated payment", () => {
    expect(demoPaymentReadiness(approvedMilestone, false)).toBe("ready");
  });

  it("waits for a real approval", () => {
    const pending = approvedMilestone.pending.map((item) =>
      item.kind === "APPROVAL" ? { ...item, state: "BLOCKING" } : item,
    );
    expect(demoPaymentReadiness({ ...approvedMilestone, pending }, false)).toBe(
      "pendingConditions",
    );
  });

  it("keeps payment on hold while an execution dispute is open", () => {
    const pending = [
      ...approvedMilestone.pending,
      {
        key: "DISPUTE:1",
        kind: "DISPUTE",
        state: "BLOCKING",
        side: "BUYER",
        subject: null,
      },
    ];
    expect(demoPaymentReadiness({ ...approvedMilestone, pending }, false)).toBe(
      "held",
    );
  });

  it("never replaces a non-paying evaluation or opens a closed contract", () => {
    const evaluation: Pick<Evaluation, "paysOut"> = { paysOut: false };
    expect(demoPaymentReadiness(approvedMilestone, false, evaluation)).toBe(
      "notPayable",
    );
    expect(demoPaymentReadiness(approvedMilestone, true)).toBe("notPayable");
  });
});

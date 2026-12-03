import { describe, expect, it } from "vitest";
import { CONTRACT_STATES } from "../types";
import {
  STATE_TONE,
  isEditableDraft,
  isOpenForReview,
  partyOf,
  WAITING_ON,
} from "./states";

const contract = { organizationId: "B010", supplierId: "S015" };

describe("partyOf", () => {
  it("the buyer's company is the buyer, the supplier's the supplier", () => {
    expect(partyOf("B010", contract)).toBe("BUYER");
    expect(partyOf("S015", contract)).toBe("SUPPLIER");
  });

  it("anyone else has no party", () => {
    expect(partyOf("OPS", contract)).toBeNull();
  });
});

describe("states", () => {
  it("every state has a tone", () => {
    for (const state of CONTRACT_STATES) expect(STATE_TONE[state]).toBeTruthy();
  });

  it("the buyer edits a draft or one sent back, nothing later", () => {
    expect(CONTRACT_STATES.filter(isEditableDraft)).toEqual([
      "DRAFT",
      "CHANGES_REQUESTED",
    ]);
  });

  it("the review is open until both parties agree", () => {
    expect(CONTRACT_STATES.filter(isOpenForReview)).toEqual([
      "DRAFT",
      "IN_REVIEW",
      "CHANGES_REQUESTED",
    ]);
  });
});

describe("whose turn", () => {
  it("every state says who it waits on; a cancelled contract on nobody", () => {
    for (const state of CONTRACT_STATES)
      expect(WAITING_ON).toHaveProperty(state);
    expect(WAITING_ON.CANCELLED).toBeNull();
  });
});

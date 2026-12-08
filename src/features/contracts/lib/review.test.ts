import { describe, expect, it } from "vitest";
import type { Confirmation, ContractState } from "../types";
import { canComment, confirmationOf, reviewActions } from "./review";

const confirmed = (party: "BUYER" | "SUPPLIER", version = 3): Confirmation => ({
  party,
  organizationId: party === "BUYER" ? "B010" : "S015",
  userId: party === "BUYER" ? "u-owner" : "u-supplier",
  contractVersion: version,
  confirmedAt: "2026-11-30T10:00:00.000Z",
});
const contract = (
  state: ContractState,
  confirmations: Confirmation[] = [],
) => ({ state, confirmations, version: 3 });

describe("reviewActions (BR-A02)", () => {
  it("the buyer drafter can request review, send to signing or cancel", () => {
    expect(reviewActions(contract("DRAFT"), "BUYER", true)).toEqual([
      "SUBMIT_REVIEW",
      "SEND_TO_SIGN",
      "CANCEL",
    ]);
    expect(reviewActions(contract("CHANGES_REQUESTED"), "BUYER", true)).toEqual(
      ["SUBMIT_REVIEW", "SEND_TO_SIGN", "CANCEL"],
    );
    expect(reviewActions(contract("DRAFT"), "SUPPLIER", false)).toEqual([]);
  });

  it("a buyer member without drafting rights only confirms", () => {
    expect(reviewActions(contract("DRAFT"), "BUYER", false)).toEqual([]);
    expect(reviewActions(contract("IN_REVIEW"), "BUYER", false)).toEqual([
      "CONFIRM",
    ]);
  });

  it("in review the supplier asks for changes or confirms", () => {
    expect(reviewActions(contract("IN_REVIEW"), "SUPPLIER", false)).toEqual([
      "REQUEST_CHANGES",
      "CONFIRM",
    ]);
  });

  it("a party that confirmed this version is not asked again (BR-A08)", () => {
    const shown = contract("IN_REVIEW", [confirmed("BUYER")]);
    expect(reviewActions(shown, "BUYER", true)).toEqual(["CANCEL"]);
    expect(reviewActions(shown, "SUPPLIER", false)).toEqual([
      "REQUEST_CHANGES",
      "CONFIRM",
    ]);
    // A confirmation of an older version no longer counts.
    const stale = contract("IN_REVIEW", [confirmed("BUYER", 2)]);
    expect(reviewActions(stale, "BUYER", true)).toEqual(["CONFIRM", "CANCEL"]);
  });

  it("nothing is left once signing starts or the contract is cancelled", () => {
    for (const state of ["SIGNING", "ACTIVE", "CANCELLED"] as const)
      expect(reviewActions(contract(state), "BUYER", true)).toEqual([]);
    expect(reviewActions(contract("AGREED"), "BUYER", true)).toEqual([
      "REOPEN",
      "CANCEL",
    ]);
    expect(reviewActions(contract("AGREED"), "SUPPLIER", false)).toEqual([]);
  });

  it("a reader of neither party (an auditor) takes no step", () => {
    expect(reviewActions(contract("IN_REVIEW"), null, true)).toEqual([]);
  });
});

describe("the review thread and confirmations", () => {
  it("is open while the terms are discussed", () => {
    expect(canComment("IN_REVIEW")).toBe(true);
    expect(canComment("DRAFT")).toBe(false);
    expect(canComment("AGREED")).toBe(false);
    expect(canComment("CANCELLED")).toBe(false);
  });

  it("finds the confirmation of a party for the version shown", () => {
    const shown = contract("IN_REVIEW", [confirmed("SUPPLIER")]);
    expect(confirmationOf(shown, "SUPPLIER")?.userId).toBe("u-supplier");
    expect(confirmationOf(shown, "BUYER")).toBeUndefined();
  });
});

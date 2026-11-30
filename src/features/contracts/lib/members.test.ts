import { describe, expect, it } from "vitest";
import { listProblems } from "./draftForm";
import {
  moveUp,
  sodClash,
  toMemberRows,
  toMembers,
  toSigners,
} from "./members";

describe("members", () => {
  it("splits duties into executed and approved milestones, and back", () => {
    const members = [
      {
        userId: "u-owner",
        party: "BUYER" as const,
        role: "CONTRACT_OWNER",
        duties: [
          { sequence: 3, duty: "APPROVER" as const },
          { sequence: 2, duty: "EXECUTOR" as const },
          { sequence: 1, duty: "APPROVER" as const },
        ],
      },
    ];
    const [row] = toMemberRows(members);
    expect(row).toMatchObject({
      executes: [2],
      approves: [1, 3],
      eventTypes: [],
    });
    expect(toMembers([row])[0].duties).toEqual([
      { sequence: 2, duty: "EXECUTOR" },
      { sequence: 1, duty: "APPROVER" },
      { sequence: 3, duty: "APPROVER" },
    ]);
  });

  it("leaves empty rows out and trims ids", () => {
    const rows = [
      {
        userId: " u-sup ",
        party: "SUPPLIER" as const,
        executes: [1],
        approves: [],
        eventTypes: [],
      },
      {
        userId: "  ",
        party: "BUYER" as const,
        executes: [],
        approves: [],
        eventTypes: [],
      },
    ];
    expect(toMembers(rows).map((m) => m.userId)).toEqual(["u-sup"]);
  });

  it("finds a milestone a member would both execute and approve (BR-A07)", () => {
    expect(sodClash({ executes: [1, 2], approves: [2, 3] })).toEqual([2]);
    expect(sodClash({ executes: [1], approves: [2] })).toEqual([]);
  });
});

describe("signers", () => {
  it("keeps the order and drops empty rows", () => {
    expect(
      toSigners([
        { party: "BUYER", userId: "u-owner" },
        { party: "SUPPLIER", userId: "" },
        { party: "SUPPLIER", userId: " u-sup" },
      ]),
    ).toEqual([
      { party: "BUYER", userId: "u-owner" },
      { party: "SUPPLIER", userId: "u-sup" },
    ]);
  });

  it("moves a signer up, never past the first", () => {
    expect(moveUp(["a", "b", "c"], 2)).toEqual(["a", "c", "b"]);
    expect(moveUp(["a", "b"], 0)).toEqual(["a", "b"]);
  });

  it("reads the service's signer problems by row", () => {
    expect(
      listProblems(
        [
          { field: "signers", code: "SIGNER_COUNT" },
          { field: "signers.1.userId", code: "INVALID_SIGNER" },
        ],
        "signers",
      ),
    ).toEqual({
      [-1]: { row: "SIGNER_COUNT" },
      1: { userId: "INVALID_SIGNER" },
    });
  });
});

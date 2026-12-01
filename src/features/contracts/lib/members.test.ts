import { describe, expect, it } from "vitest";
import { listProblems } from "./draftForm";
import {
  isMemberSigner,
  move,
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

  it("sends every row in screen order, trimmed, so problems match the rows", () => {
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
    expect(toMembers(rows).map((m) => m.userId)).toEqual(["u-sup", ""]);
  });

  it("finds a milestone a member would both execute and approve (BR-A07)", () => {
    expect(sodClash({ executes: [1, 2], approves: [2, 3] })).toEqual([2]);
    expect(sodClash({ executes: [1], approves: [2] })).toEqual([]);
  });
});

describe("signers", () => {
  it("keeps the order and every row", () => {
    expect(
      toSigners([
        { party: "BUYER", userId: "u-owner" },
        { party: "SUPPLIER", userId: "" },
        { party: "SUPPLIER", userId: " u-sup" },
      ]),
    ).toEqual([
      { party: "BUYER", userId: "u-owner" },
      { party: "SUPPLIER", userId: "" },
      { party: "SUPPLIER", userId: "u-sup" },
    ]);
  });

  it("moves a signer up or down, never past the ends", () => {
    expect(move(["a", "b", "c"], 2, -1)).toEqual(["a", "c", "b"]);
    expect(move(["a", "b", "c"], 0, 1)).toEqual(["b", "a", "c"]);
    expect(move(["a", "b"], 0, -1)).toEqual(["a", "b"]);
    expect(move(["a", "b"], 1, 1)).toEqual(["a", "b"]);
  });

  it("a signer must still be a member of their party", () => {
    const rows = [
      {
        userId: "u-owner",
        party: "BUYER" as const,
        executes: [],
        approves: [],
        eventTypes: [],
      },
    ];
    expect(isMemberSigner({ party: "BUYER", userId: "u-owner" }, rows)).toBe(
      true,
    );
    expect(isMemberSigner({ party: "SUPPLIER", userId: "u-owner" }, rows)).toBe(
      false,
    );
    expect(isMemberSigner({ party: "BUYER", userId: "u-gone" }, rows)).toBe(
      false,
    );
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

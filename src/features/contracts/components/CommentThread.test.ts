import { describe, expect, it } from "vitest";
import type { ContractComment } from "../types";
import { arrangeComments, initialOf } from "./CommentThread";
import { unreadCount } from "./CommentDock";

const at = (userId: string, createdAt: string): ContractComment => ({
  id: `${userId}-${createdAt}`,
  contractId: "B010-2026-0001",
  userId,
  party: userId === "u-owner" ? "BUYER" : "SUPPLIER",
  text: "…",
  createdAt,
});

describe("the chat layout of the review thread", () => {
  it("marks the other party's people with their company's first letter", () => {
    expect(initialOf("Phú Minh Technology JSC")).toBe("P");
    expect(initialOf(" nova an")).toBe("N");
    expect(initialOf("")).toBe("?");
  });

  it("starts a block per sender, a new one after five minutes or a new day", () => {
    const rows = arrangeComments([
      at("u-owner", "2026-11-30T09:00:00.000Z"),
      at("u-owner", "2026-11-30T09:02:00.000Z"),
      at("u-supplier", "2026-11-30T09:03:00.000Z"),
      at("u-supplier", "2026-11-30T09:20:00.000Z"),
      at("u-supplier", "2026-12-02T09:21:00.000Z"),
    ]);
    expect(rows.map((row) => row.first)).toEqual([
      true,
      false,
      true,
      true,
      true,
    ]);
    expect(rows.map((row) => row.day !== null)).toEqual([
      true,
      false,
      false,
      false,
      true,
    ]);
  });
});

describe("the chat corner", () => {
  it("counts the other people's messages written since the chat was last opened", () => {
    const thread = [
      at("u-supplier", "2026-11-30T09:00:00.000Z"),
      at("u-owner", "2026-11-30T09:05:00.000Z"),
      at("u-supplier", "2026-11-30T09:10:00.000Z"),
    ];
    expect(unreadCount(thread, "u-owner", null)).toBe(2);
    expect(unreadCount(thread, "u-owner", "2026-11-30T09:00:00.000Z")).toBe(1);
    expect(unreadCount(thread, "u-owner", "2026-11-30T09:10:00.000Z")).toBe(0);
  });
});

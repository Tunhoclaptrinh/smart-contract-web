import { describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { usePersistentDraft } from "./usePersistentDraft";

describe("usePersistentDraft", () => {
  it("keeps what was typed across a reload, until cleared", () => {
    const first = renderHook(() => usePersistentDraft<{ title: string }>("k"));
    expect(first.result.current.draft).toBeUndefined();
    act(() => first.result.current.save({ title: "Máy chủ" }));
    // Saving writes the browser only: the open form already shows what was typed.
    expect(first.result.current.draft).toBeUndefined();

    const reloaded = renderHook(() =>
      usePersistentDraft<{ title: string }>("k"),
    );
    expect(reloaded.result.current.draft).toEqual({ title: "Máy chủ" });
    act(() => reloaded.result.current.clear());
    expect(reloaded.result.current.draft).toBeUndefined();
    expect(localStorage.getItem("k")).toBeNull();
  });

  it("stores through the codec, e.g. dates as text", () => {
    const codec = {
      write: (d: Date) => d.toISOString(),
      read: (s: unknown) => (typeof s === "string" ? new Date(s) : undefined),
    };
    const { result } = renderHook(() => usePersistentDraft("d", codec));
    act(() => result.current.save(new Date("2026-12-01T00:00:00Z")));
    expect(localStorage.getItem("d")).toBe('"2026-12-01T00:00:00.000Z"');
    const again = renderHook(() => usePersistentDraft("d", codec));
    expect(again.result.current.draft?.getTime()).toBe(
      Date.parse("2026-12-01T00:00:00Z"),
    );
  });

  it("ignores stored data that is broken or no longer fits", () => {
    localStorage.setItem("bad", "{not json");
    expect(
      renderHook(() => usePersistentDraft("bad")).result.current.draft,
    ).toBeUndefined();
    localStorage.setItem("old", '"v1"');
    const codec = { write: (v: number) => v, read: () => undefined };
    expect(
      renderHook(() => usePersistentDraft("old", codec)).result.current.draft,
    ).toBeUndefined();
  });

  it("still works when the browser refuses to store", () => {
    const setItem = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new Error("QuotaExceededError");
      });
    const { result } = renderHook(() => usePersistentDraft<string>("q"));
    expect(() => act(() => result.current.save("x"))).not.toThrow();
    expect(result.current.draft).toBeUndefined();
    setItem.mockRestore();
  });
});

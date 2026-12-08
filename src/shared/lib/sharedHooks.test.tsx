import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useAsync } from "../../../packages/ui/src/hooks/useAsync";
import { useFilters } from "../../../packages/ui/src/hooks/useFilters";

describe("shared generic hooks", () => {
  it("normalizes a rejected string to Error and recovers on the next request", async () => {
    const { result } = renderHook(() => useAsync<{ id: string }>());
    await act(async () => {
      expect(
        await result.current.execute(() => Promise.reject("offline")),
      ).toBeNull();
    });
    expect(result.current.error).toBeInstanceOf(Error);
    expect(result.current.error?.message).toBe("offline");
    await act(async () => {
      expect(await result.current.execute(async () => ({ id: "r1" }))).toEqual({
        id: "r1",
      });
    });
    expect(result.current).toMatchObject({
      error: null,
      loading: false,
      data: { id: "r1" },
    });
  });

  it("keeps the original Error and its details", async () => {
    const error = new Error("failed", { cause: "network" });
    const { result } = renderHook(() => useAsync<string>());
    await act(async () => {
      await result.current.execute(() => Promise.reject(error));
    });
    expect(result.current.error).toBe(error);
  });

  it("keeps typed filter values, omits empty values and restores defaults", () => {
    interface Filters {
      search: string;
      minimum: number;
      approved: boolean;
      absent?: string;
    }
    const initial: Filters = { search: "", minimum: 0, approved: false };
    const { result } = renderHook(() => useFilters<Filters>(initial));
    act(() => {
      result.current.updateFilter("search", "contract");
    });
    expect(result.current.getActiveFilters()).toEqual({
      search: "contract",
      minimum: 0,
      approved: false,
    });
    expect(result.current.activeFilterCount()).toBe(3);
    expect(result.current.hasActiveFilters()).toBe(true);
    act(() => {
      result.current.removeFilter("search");
    });
    expect(result.current.getActiveFilters()).toEqual({
      minimum: 0,
      approved: false,
    });
    act(() => {
      result.current.clearFilters();
    });
    expect(result.current.filters).toEqual(initial);
    expect(result.current.hasActiveFilters()).toBe(false);
    // Compile-time regression: field keys and their value types stay linked.
    if (false) {
      // @ts-expect-error minimum requires a number
      result.current.updateFilter("minimum", "wrong");
      // @ts-expect-error undeclared filter key
      result.current.updateFilter("missing", true);
    }
  });
});

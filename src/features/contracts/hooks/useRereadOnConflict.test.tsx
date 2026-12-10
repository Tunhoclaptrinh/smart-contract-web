import { describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiError } from "@scw/api-client";
import { useRereadOnConflict } from "./useRereadOnConflict";

const setup = () => {
  const client = new QueryClient();
  const invalidate = vi.spyOn(client, "invalidateQueries");
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const { result } = renderHook(
    () => useRereadOnConflict(["contract", "B010-2026-0001"]),
    { wrapper },
  );
  return { reread: result.current, invalidate };
};

describe("useRereadOnConflict", () => {
  it("reads the contract again after a version conflict", () => {
    const { reread, invalidate } = setup();
    reread(new ApiError(409, "VERSION_CONFLICT", ""));
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: ["contract", "B010-2026-0001"],
    });
  });

  it("leaves other errors alone", () => {
    const { reread, invalidate } = setup();
    reread(new ApiError(422, "INVALID_PENALTY", ""));
    reread(new Error("offline"));
    expect(invalidate).not.toHaveBeenCalled();
  });
});

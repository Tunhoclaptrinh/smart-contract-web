import { describe, expect, expectTypeOf, it } from "vitest";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { isOneOf, useUrlChoice } from "./useUrlChoice";

const VIEWS = ["milestones", "signing", "history"] as const;
type View = (typeof VIEWS)[number];

/** The hook and the address it leaves, under a router opened at `url`. */
function setup(url: string) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <MemoryRouter initialEntries={[url]}>{children}</MemoryRouter>
  );
  return renderHook(
    () => {
      const [view, setView] = useUrlChoice<View>("tab", VIEWS, "milestones");
      const location = useLocation();
      return { view, setView, search: location.search };
    },
    { wrapper },
  );
}

describe("isOneOf", () => {
  it("accepts only the choices given", () => {
    expect(isOneOf(VIEWS, "signing")).toBe(true);
    expect(isOneOf(VIEWS, "Signing")).toBe(false);
    expect(isOneOf(VIEWS, "")).toBe(false);
    expect(isOneOf(VIEWS, null)).toBe(false);
    expect(isOneOf(VIEWS, undefined)).toBe(false);
  });

  it("narrows the value to the union of the choices", () => {
    const value: string = "history";
    expectTypeOf(value).toEqualTypeOf<string>();
    expect(isOneOf(VIEWS, value)).toBe(true);
    if (isOneOf(VIEWS, value)) expectTypeOf(value).toEqualTypeOf<View>();
    expectTypeOf(isOneOf<View>)
      .parameter(1)
      .toEqualTypeOf<string | null | undefined>();
  });
});

describe("useUrlChoice", () => {
  it("reads the choice from the address", () => {
    const { result } = setup("/contracts/C1?tab=signing");
    expect(result.current.view).toBe("signing");
  });

  it("reads the fallback when the parameter is missing or unknown", () => {
    expect(setup("/contracts/C1").result.current.view).toBe("milestones");
    expect(setup("/contracts/C1?tab=hacked").result.current.view).toBe(
      "milestones",
    );
  });

  it("writes the choice into the address and keeps the other parameters", () => {
    const { result } = setup("/contracts/C1?from=list");
    act(() => result.current.setView("history"));
    expect(result.current.view).toBe("history");
    expect(result.current.search).toBe("?from=list&tab=history");
  });

  it("choosing the fallback removes the parameter", () => {
    const { result } = setup("/contracts/C1?tab=signing");
    act(() => result.current.setView("milestones"));
    expect(result.current.view).toBe("milestones");
    expect(result.current.search).toBe("");
  });
});

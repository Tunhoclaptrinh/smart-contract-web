import { describe, expect, it } from "vitest";
import { prefetchRoute } from "./routePrefetch";

describe("routePrefetch", () => {
  it("prefetches known routes without throwing and skips unknown routes", () => {
    expect(() => prefetchRoute("/home")).not.toThrow();
    expect(() => prefetchRoute("/home")).not.toThrow();
    expect(() => prefetchRoute("/account")).not.toThrow();
    expect(() => prefetchRoute("/does-not-exist")).not.toThrow();
  });
});

import { describe, expect, it } from "vitest";
import { listParams, toListPage } from "./listing";

describe("listParams", () => {
  it("sends one state, the search and the page", () => {
    const params = listParams({
      page: 2,
      limit: 10,
      search: "  thiết bị ",
      filters: { state: ["IN_REVIEW"] },
    });
    expect(Object.fromEntries(params)).toEqual({
      status: "IN_REVIEW",
      search: "thiết bị",
      page: "2",
      pageSize: "10",
    });
  });

  it("leaves the state out when none or several are chosen, or it is unknown", () => {
    expect(
      listParams({ filters: { state: ["DRAFT", "ACTIVE"] } }).has("status"),
    ).toBe(false);
    expect(listParams({ filters: { state: ["PAID"] } }).has("status")).toBe(
      false,
    );
    expect(listParams({}).has("status")).toBe(false);
  });

  it("keeps page and size inside what the service accepts", () => {
    const params = listParams({ page: 0, limit: 500, search: "x".repeat(150) });
    expect(params.get("page")).toBe("1");
    expect(params.get("pageSize")).toBe("100");
    expect(params.get("search")).toHaveLength(100);
  });
});

describe("toListPage", () => {
  it("counts the pages from the total", () => {
    const page = toListPage({ items: ["a"], total: 21, page: 1, pageSize: 10 });
    expect(page).toMatchObject({
      total: 21,
      limit: 10,
      totalPages: 3,
      facets: {},
    });
  });

  it("an empty list still has one page", () => {
    expect(
      toListPage({ items: [], total: 0, page: 1, pageSize: 10 }).totalPages,
    ).toBe(1);
  });
});

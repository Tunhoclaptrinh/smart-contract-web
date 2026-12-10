import { describe, expect, it } from "vitest";
import { listParams, toListPage } from "./listing";

describe("listParams", () => {
  it("sends the shared list query: page, size, search, JSON filters, sort", () => {
    const params = listParams({
      page: 2,
      limit: 10,
      search: "  thiết bị ",
      filters: { status: ["IN_REVIEW"], type: ["SERVICES"] },
      sortBy: "valueVnd",
      sortOrder: "desc",
    });
    expect(Object.fromEntries(params)).toEqual({
      search: "thiết bị",
      page: "2",
      limit: "10",
      filters: JSON.stringify({ status: ["IN_REVIEW"], type: ["SERVICES"] }),
      sortBy: "valueVnd",
      sortOrder: "desc",
    });
  });

  it("drops an unknown state, empty filters and a sort the service does not take", () => {
    expect(listParams({ filters: { status: ["PAID"] } }).has("filters")).toBe(
      false,
    );
    expect(listParams({ filters: { type: [] } }).has("filters")).toBe(false);
    expect(listParams({ sortBy: "secret" }).has("sortBy")).toBe(false);
  });

  it("keeps page and size inside what the service accepts", () => {
    const params = listParams({ page: 0, limit: 500, search: "x".repeat(250) });
    expect(params.get("page")).toBe("1");
    expect(params.get("limit")).toBe("100");
    expect(params.get("search")).toHaveLength(200);
  });
});

describe("toListPage", () => {
  it("keeps the service's totals and facets", () => {
    const facets = { status: [{ value: "DRAFT", count: 2 }] };
    const page = toListPage({
      items: [],
      total: 21,
      page: 1,
      pageSize: 10,
      limit: 10,
      totalPages: 3,
      scopeTotal: 30,
      facets,
    });
    expect(page).toMatchObject({
      total: 21,
      limit: 10,
      totalPages: 3,
      scopeTotal: 30,
      facets,
    });
  });

  it("an older answer without facets still has one page and no counts", () => {
    expect(
      toListPage({ items: [], total: 0, page: 1, pageSize: 10 }),
    ).toMatchObject({
      totalPages: 1,
      facets: {},
    });
  });
});

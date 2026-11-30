import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { renderWithApp, testUser } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";
import type { ContractSummary } from "../types";
import ContractListPage from "./ContractListPage";

const READ = ["contracts:read"];
const DRAFT = [...READ, "contracts:draft-write"];

const row = (overrides: Partial<ContractSummary> = {}): ContractSummary => ({
  id: "c-1",
  code: "B010-2026-0001",
  title: "Cung cấp máy chủ",
  state: "DRAFT",
  type: "GOODS_SUPPLY",
  organizationId: "B010",
  supplierId: "S015",
  valueMillion: "1250.50",
  startDate: "2026-12-01",
  endDate: "2027-06-30",
  version: 1,
  updatedAt: "2026-11-28T10:00:00.000Z",
  ...overrides,
});

/** Answers `GET /contracts` with `items` and records every query string it was sent. */
function serve(items: ContractSummary[]) {
  const queries: URLSearchParams[] = [];
  server.use(
    http.get("*/api/v1/contracts", ({ request }) => {
      queries.push(new URL(request.url).searchParams);
      return ok({ items, total: items.length, page: 1, pageSize: 10 });
    }),
  );
  return queries;
}

function renderList(permissions = DRAFT, user = {}) {
  return renderWithApp(
    <Routes>
      <Route path="/contracts" element={<ContractListPage />} />
      <Route path="/contracts/new" element={<div data-testid="new-page" />} />
      <Route
        path="/contracts/:id/review"
        element={<div data-testid="review-page" />}
      />
    </Routes>,
    { path: "/contracts", user: testUser({ permissions, ...user }) },
  );
}

describe("contract list", () => {
  it("shows the contracts the service returns, with state and value", async () => {
    serve([row(), row({ id: "c-2", code: "B010-2026-0002", state: "AGREED" })]);
    renderList();
    expect(await screen.findByText("B010-2026-0001")).toBeInTheDocument();
    expect(screen.getByText("B010-2026-0002")).toBeInTheDocument();
    expect(screen.getAllByText("Đã thống nhất").length).toBeGreaterThan(0);
    expect(screen.getAllByText("1.250,50").length).toBeGreaterThan(0);
  });

  it("a state tab asks the service for that state only", async () => {
    const queries = serve([row()]);
    renderList();
    await screen.findByText("B010-2026-0001");
    await userEvent.setup().click(screen.getByRole("tab", { name: "Cần sửa" }));
    await screen.findByText("B010-2026-0001");
    expect(queries.at(-1)?.get("status")).toBe("CHANGES_REQUESTED");
    expect(queries[0].has("status")).toBe(false);
  });

  it("the buyer drafter continues a draft, and may start a new one", async () => {
    serve([row()]);
    renderList();
    const user = userEvent.setup();
    await screen.findByText("B010-2026-0001");
    expect(screen.getByTestId("new-contract-link")).toBeInTheDocument();
    await user.click(
      screen.getAllByRole("button", { name: "Tiếp tục soạn" })[0],
    );
    expect(await screen.findByTestId("new-page")).toBeInTheDocument();
  });

  it("the supplier only reviews, and is told what it sees (BR-A01)", async () => {
    serve([row({ state: "IN_REVIEW" })]);
    renderList(READ, { role: "SUPPLIER", organizationId: "S015" });
    await screen.findByText("B010-2026-0001");
    expect(screen.queryByTestId("new-contract-link")).not.toBeInTheDocument();
    expect(
      screen.getByText(/bên mua đã gửi cho bạn rà soát/),
    ).toBeInTheDocument();
    // The other party is the buyer.
    expect(screen.getAllByText("B010").length).toBeGreaterThan(0);
    await userEvent
      .setup()
      .click(screen.getAllByRole("button", { name: "Rà soát" })[0]);
    expect(await screen.findByTestId("review-page")).toBeInTheDocument();
  });

  it("says so when the list cannot be loaded", async () => {
    server.use(
      http.get("*/api/v1/contracts", () => fail(500, "INTERNAL_ERROR")),
    );
    renderList();
    expect(
      await screen.findByTestId("contract-list-error"),
    ).toBeInTheDocument();
  });

  it("a user without contracts:read gets the forbidden page", () => {
    renderList([]);
    expect(screen.getByTestId("forbidden")).toBeInTheDocument();
  });
});

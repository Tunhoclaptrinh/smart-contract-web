import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes, useParams } from "react-router-dom";
import { renderWithApp, testUser } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";
import type { ContractSummary } from "../types";
import ContractListPage from "./ContractListPage";

const READ = ["contracts:read"];

const row = (overrides: Partial<ContractSummary> = {}): ContractSummary => ({
  id: "c-1",
  code: "B010-2026-0001",
  title: "Cung cấp máy chủ",
  state: "DRAFT",
  type: "GOODS_SUPPLY",
  organizationId: "B010",
  supplierId: "S015",
  valueVnd: "1250500000",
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

function ReviewStub() {
  return <div data-testid="review-page">{useParams().id}</div>;
}

function renderList(permissions = READ, user = {}, path = "/contracts") {
  return renderWithApp(
    <Routes>
      <Route path="/contracts" element={<ContractListPage />} />
      <Route path="/contracts/new" element={<div data-testid="new-page" />} />
      <Route path="/contracts/:id" element={<ReviewStub />} />
    </Routes>,
    { path, user: testUser({ permissions, ...user }) },
  );
}

describe("contract list", () => {
  it("shows the contracts the service returns: state, compact VND value with full tooltip, and term", async () => {
    serve([row(), row({ id: "c-2", code: "B010-2026-0002", state: "AGREED" })]);
    renderList();
    expect(await screen.findByText("B010-2026-0001")).toBeInTheDocument();
    expect(screen.getByText("B010-2026-0002")).toBeInTheDocument();
    expect(screen.getAllByText("Đã thống nhất").length).toBeGreaterThan(0);
    const valueNodes = screen.getAllByText("1,25 tỷ");
    expect(valueNodes.length).toBeGreaterThan(0);
    expect(valueNodes[0]).toHaveAttribute("aria-label", "1.250.500.000 ₫");
    expect(
      screen.getAllByText("01/12/2026 – 30/06/2027").length,
    ).toBeGreaterThan(0);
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

  it("an unknown state in a link lists everything under the All tab", async () => {
    const queries = serve([row()]);
    renderList(READ, {}, "/contracts?f.state=PAID");
    await screen.findByText("B010-2026-0001");
    expect(queries[0].has("status")).toBe(false);
    expect(screen.getByRole("tab", { name: "Tất cả" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  it("the supplier sees the buyer as the other party and is told why (BR-A01)", async () => {
    serve([row({ state: "IN_REVIEW" })]);
    renderList(READ, { role: "SUPPLIER", organizationId: "S015" });
    await screen.findByText("B010-2026-0001");
    expect(
      screen.getByText(/bên mua đã gửi cho bạn rà soát/),
    ).toBeInTheDocument();
    expect(screen.getAllByText("B010").length).toBeGreaterThan(0);
  });

  it("a reader of neither company sees both companies", async () => {
    serve([row()]);
    renderList(READ, { role: "AUDITOR", organizationId: "OPS" });
    expect((await screen.findAllByText("B010 / S015")).length).toBeGreaterThan(
      0,
    );
  });

  it("a rejected query shows the error with a retry, not stale rows", async () => {
    server.use(
      http.get("*/api/v1/contracts", () => fail(400, "VALIDATION_FAILED")),
    );
    renderList();
    expect(
      await screen.findByTestId("contract-list-error"),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Thử lại" })).toBeInTheDocument();
    expect(screen.queryByText("B010-2026-0001")).not.toBeInTheDocument();
  });

  it("the buyer drafter continues a draft, and may start a new one", async () => {
    serve([row(), row({ id: "c-2", code: "B010-2026-0002", state: "AGREED" })]);
    renderList([...READ, "contracts:draft-write"]);
    await screen.findByText("B010-2026-0001");
    expect(screen.getByTestId("new-contract-link")).toBeInTheDocument();
    // Only the open draft offers it; the agreed contract is past drafting.
    const more = screen.getAllByRole("button", { name: "Thao tác khác" });
    expect(more).toHaveLength(1);
    const user = userEvent.setup();
    await user.click(more[0]);
    await user.click(await screen.findByText("Tiếp tục soạn"));
    expect(await screen.findByTestId("new-page")).toBeInTheDocument();
  });

  it("every row opens the review of its contract", async () => {
    serve([row(), row({ id: "c-2", code: "B010-2026-0002", state: "AGREED" })]);
    renderList();
    await screen.findByText("B010-2026-0001");
    const open = screen.getAllByRole("button", { name: "Mở hợp đồng" });
    expect(open).toHaveLength(2);
    await userEvent.setup().click(open[1]);
    expect(await screen.findByTestId("review-page")).toHaveTextContent("c-2");
  });

  it("a reader without drafting rights gets neither", async () => {
    serve([row()]);
    renderList();
    await screen.findByText("B010-2026-0001");
    expect(screen.queryByTestId("new-contract-link")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Tiếp tục soạn" }),
    ).not.toBeInTheDocument();
  });

  it("the tiles count every contract by state and the caller's turn; a tile opens its tab", async () => {
    const queries = serve([
      row(),
      row({ id: "c-2", state: "IN_REVIEW" }),
      row({ id: "c-3", state: "AGREED" }),
      row({ id: "c-4", state: "CANCELLED" }),
    ]);
    renderList([...READ, "contracts:draft-write"]);
    await screen.findAllByText("B010-2026-0001");
    const tile = (title: string) =>
      screen
        .getAllByText(title)
        .map((node) => node.closest("[class*='stat']") ?? node.parentElement)
        .find((node) => /\d/.test(node?.textContent ?? ""));
    // The draft, the review and the agreed contract wait on this buyer drafter.
    expect(tile("Đến lượt tôi")).toHaveTextContent("3");
    expect(tile("Đang rà soát")).toHaveTextContent("1");
    // The tiles read every page of the list, at the largest page size.
    expect(queries.some((q) => q.get("pageSize") === "100")).toBe(true);

    await userEvent.setup().click(tile("Đang rà soát")!);
    await screen.findAllByText("B010-2026-0001");
    expect(queries.at(-1)?.get("status")).toBe("IN_REVIEW");
  });

  it("the waiting column names the step, as the caller's own when it is theirs", async () => {
    serve([row(), row({ id: "c-2", state: "ACTIVE" })]);
    renderList([...READ, "contracts:draft-write"]);
    expect(await screen.findAllByTestId("my-turn")).not.toHaveLength(0);
    expect(screen.getAllByText("soạn tiếp điều khoản").length).toBeGreaterThan(
      0,
    );
    expect(screen.getAllByText("Thực hiện các mốc").length).toBeGreaterThan(0);
  });

  it("a reader of organizations sees the other company's name", async () => {
    serve([row()]);
    server.use(
      http.get("*/api/v1/resources/organizations", () =>
        ok({
          items: [{ id: "S015", name: "Phú Minh Technology JSC" }],
          total: 1,
          page: 1,
          limit: 100,
        }),
      ),
    );
    renderList([...READ, "organizations:read"]);
    expect(
      (await screen.findAllByText("S015 · Phú Minh Technology JSC")).length,
    ).toBeGreaterThan(0);
  });

  it("a user without contracts:read gets the forbidden page", () => {
    renderList([]);
    expect(screen.getByTestId("forbidden")).toBeInTheDocument();
  });
});

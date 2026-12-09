import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "antd";
import { Route, Routes, useParams } from "react-router-dom";
import { renderWithApp, testUser } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";
import type { Contract, ContractSummary } from "../types";
import ContractListPage from "./ContractListPage";

const READ = ["contracts:read"];

const row = (overrides: Partial<ContractSummary> = {}): ContractSummary => ({
  id: "B010-2026-0001",
  code: "B010-2026-0001",
  title: "Cung cấp máy chủ",
  state: "DRAFT",
  type: "GOODS_SUPPLY",
  organizationId: "B010",
  supplierId: "S015",
  buyerName: "Nova An Business JSC",
  supplierName: "Phú Minh Technology JSC",
  approvalPolicy: "SINGLE_BUYER_APPROVAL",
  yourTurn: false,
  valueVnd: "1250500000",
  startDate: "2026-12-01",
  endDate: "2027-06-30",
  version: 1,
  updatedAt: "2026-11-28T10:00:00.000Z",
  ...overrides,
});

const facets = {
  status: [
    { value: "DRAFT", count: 3 },
    { value: "IN_REVIEW", count: 1 },
  ],
  yourTurn: [
    { value: "true", count: 2 },
    { value: "false", count: 2 },
  ],
  supplier: [{ value: "Phú Minh Technology JSC", count: 4 }],
  type: [{ value: "GOODS_SUPPLY", count: 4 }],
  policy: [{ value: "SINGLE_BUYER_APPROVAL", count: 4 }],
};

/** Answers `GET /contracts` with `items` and the facets, recording every query string sent. */
function serve(items: ContractSummary[]) {
  const queries: URLSearchParams[] = [];
  server.use(
    http.get("*/api/v1/contracts", ({ request }) => {
      queries.push(new URL(request.url).searchParams);
      return ok({
        items,
        total: items.length,
        page: 1,
        limit: 10,
        pageSize: 10,
        totalPages: 1,
        scopeTotal: 4,
        facets,
      });
    }),
  );
  return queries;
}

function ReviewStub() {
  return <div data-testid="review-page">{useParams().id}</div>;
}

function SigningStub() {
  return <div data-testid="signing-page">{useParams().id}</div>;
}

function ExecutionStub() {
  return <div data-testid="execution-page">{useParams().contractId}</div>;
}

function renderList(permissions = READ, user = {}) {
  return renderWithApp(
    <App>
      <Routes>
        <Route path="/contracts" element={<ContractListPage />} />
        <Route path="/contracts/new" element={<div data-testid="new-page" />} />
        <Route path="/contracts/:id" element={<ReviewStub />} />
        <Route path="/contracts/:id/signing" element={<SigningStub />} />
        <Route
          path="/execution/contracts/:contractId"
          element={<ExecutionStub />}
        />
      </Routes>
    </App>,
    { path: "/contracts", user: testUser({ permissions, ...user }) },
  );
}

const tile = (title: string) =>
  screen
    .getAllByText(title)
    .map((node) => node.closest("[class*='stat']") ?? node.parentElement)
    .find((node) => /\d/.test(node?.textContent ?? ""));

describe("contract list", () => {
  it("shows the contract, the other company by name, the full VND value and the state", async () => {
    serve([row()]);
    renderList();
    expect(
      (await screen.findAllByText("B010-2026-0001")).length,
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByText("Phú Minh Technology JSC").length,
    ).toBeGreaterThan(0);
    expect(screen.getAllByText("1.250.500.000 ₫").length).toBeGreaterThan(0);
    expect(screen.queryByText("1,25 tỷ")).toBeNull();
  });

  it("the tiles count from the service's facets; a tile filters the list", async () => {
    const queries = serve([row()]);
    renderList();
    await screen.findAllByText("B010-2026-0001");
    expect(tile("Đến lượt tôi")).toHaveTextContent("2");
    expect(tile("Đang rà soát")).toHaveTextContent("1");
    await userEvent.setup().click(tile("Đến lượt tôi")!);
    await waitFor(() =>
      expect(JSON.parse(queries.at(-1)?.get("filters") ?? "{}")).toEqual({
        yourTurn: [true],
      }),
    );
  });

  it("tabs show only the states that have contracts, and filter by state", async () => {
    const queries = serve([row()]);
    renderList();
    await screen.findAllByText("B010-2026-0001");
    expect(
      screen.getByRole("tab", { name: "Đang rà soát" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Có hiệu lực" })).toBeNull();
    await userEvent
      .setup()
      .click(screen.getByRole("tab", { name: "Bản nháp" }));
    await waitFor(() =>
      expect(JSON.parse(queries.at(-1)?.get("filters") ?? "{}")).toEqual({
        status: ["DRAFT"],
      }),
    );
  });

  it("the caller's turn leads with You and offers to go on with the draft", async () => {
    serve([row({ yourTurn: true })]);
    renderList([...READ, "contracts:draft-write"]);
    expect((await screen.findAllByText("Bạn:")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("soạn tiếp điều khoản").length).toBeGreaterThan(
      0,
    );
    await userEvent
      .setup()
      .click(screen.getAllByRole("button", { name: "Tiếp tục hồ sơ" })[0]);
    expect(await screen.findByTestId("new-page")).toBeInTheDocument();
  });

  it("checks the live signing step even when Contract lists both signers as their turn", async () => {
    const currentId = "B010-2026-0002";
    serve([
      row({ state: "SIGNING", yourTurn: true }),
      row({ id: currentId, code: currentId, state: "SIGNING", yourTurn: true }),
    ]);
    server.use(
      http.get("*/api/v1/templates/evidence-types", () => ok([])),
      http.get("*/api/v1/templates/contract-types", () => ok([])),
      http.get("*/api/v1/signing-sessions", () =>
        ok([
          {
            contractId: "B010-2026-0001",
            status: "IN_PROGRESS",
            userStepStatus: "WAITING",
          },
          {
            contractId: currentId,
            status: "IN_PROGRESS",
            userStepStatus: "CURRENT",
          },
        ]),
      ),
    );
    renderList([...READ, "signing:verify", "signing:sign"]);
    const signNow = await screen.findByRole("button", { name: "Ký ngay" });
    expect(
      screen.getByRole("button", { name: "Xem trình tự ký" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Đang chờ ký")).toBeInTheDocument();
    await userEvent.click(signNow);
    expect(await screen.findByTestId("signing-page")).toHaveTextContent(
      currentId,
    );
  });

  it("the primary action opens the execution workspace of an active contract", async () => {
    serve([row({ state: "ACTIVE", yourTurn: true })]);
    renderList();
    await userEvent.click(
      await screen.findByRole("button", { name: "Mở hợp đồng" }),
    );
    expect(await screen.findByTestId("execution-page")).toHaveTextContent(
      "B010-2026-0001",
    );
  });

  it.each([
    { state: "DRAFT", screenId: "review-page" },
    { state: "ACTIVE", screenId: "execution-page" },
  ] as const)(
    "opens the $state contract from its quick view",
    async ({ state, screenId }) => {
      const contract = row({ state });
      serve([contract]);
      server.use(
        http.get("*/api/v1/contracts/:id", () =>
          ok({
            ...contract,
            approvalPolicy: "SINGLE_BUYER_APPROVAL",
            graceDays: 5,
            penaltyRatePct: "0.10",
            maxPenaltyPct: "8.00",
            paymentTermDays: 30,
            latePaymentRatePct: "10.00",
            milestones: [],
            members: [{ userId: "u-owner", party: "BUYER", duties: [] }],
            signers: [{ party: "BUYER", userId: "u-owner" }],
            confirmations: [],
          } as unknown as Contract),
        ),
      );
      renderList();
      const user = userEvent.setup();
      await user.click((await screen.findAllByText("Cung cấp máy chủ"))[0]);
      const dialog = await screen.findByRole("dialog");
      expect(
        await within(dialog).findByText("Nova An Business JSC"),
      ).toBeInTheDocument();
      expect(within(dialog).getByText(/Ân hạn 5 ngày/)).toBeInTheDocument();
      await user.click(within(dialog).getByTestId("modal-open-page"));
      expect(await screen.findByTestId(screenId)).toHaveTextContent(
        "B010-2026-0001",
      );
    },
  );

  it("a supplier sees the buyer as the other party and is told why", async () => {
    serve([row({ state: "IN_REVIEW" })]);
    renderList(READ, { role: "SUPPLIER", organizationId: "S015" });
    expect(
      (await screen.findAllByText("Nova An Business JSC")).length,
    ).toBeGreaterThan(0);
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });

  it("a rejected query shows the error, not stale rows", async () => {
    serve([row()]);
    renderList();
    await screen.findAllByText("B010-2026-0001");
    server.use(
      http.get("*/api/v1/contracts", () => fail(400, "INVALID_FILTER")),
    );
    await userEvent
      .setup()
      .click(screen.getByRole("tab", { name: "Bản nháp" }));
    // A sentence the drafter can read, never the service's raw code.
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Không tải được danh sách hợp đồng.");
    expect(alert).not.toHaveTextContent("INVALID_FILTER");
    expect(screen.queryByText("B010-2026-0001")).toBeNull();
  });

  it("only a drafter has the new-contract link", async () => {
    serve([row()]);
    const { unmount } = renderList();
    await screen.findAllByText("B010-2026-0001");
    expect(screen.queryByTestId("upload-contract-link")).toBeNull();
    unmount();
    renderList([...READ, "contracts:draft-write"]);
    expect(
      await screen.findByTestId("upload-contract-link"),
    ).toBeInTheDocument();
  });

  it("a user without contracts:read gets the forbidden page", () => {
    renderList([]);
    expect(screen.getByTestId("forbidden")).toBeInTheDocument();
  });
});

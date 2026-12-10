import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "antd";
import { renderWithApp, testUser } from "@/test/render";
import { HttpResponse } from "msw";
import { http, ok, server } from "@/test/server";
import ApprovalTiersPage from "./ApprovalTiersPage";

const ADMIN = ["contract-templates:read", "contract-templates:update"];
const ALL = [
  "AUTO_IF_ALL_CONDITIONS",
  "SINGLE_BUYER_APPROVAL",
  "DUAL_APPROVAL",
  "FINANCE_PLUS_OWNER",
];
const TWO = ["DUAL_APPROVAL", "FINANCE_PLUS_OWNER"];
const tiers = (version = 1) => ({
  id: "DEFAULT",
  version,
  updatedAt: null,
  tiers: [
    { aboveVnd: "0", policies: ALL },
    { aboveVnd: "1000000000", policies: TWO },
  ],
});

function renderPage(permissions = ADMIN) {
  return renderWithApp(
    <App>
      <ApprovalTiersPage />
    </App>,
    { path: "/platform/approval-tiers", user: testUser({ permissions }) },
  );
}

describe("approval tiers", () => {
  it("shows each tier: every contract first, then the amounts with their policies", async () => {
    server.use(
      http.get("*/api/v1/templates/approval-tiers", () => ok(tiers())),
    );
    renderPage();
    const rows = await screen.findAllByTestId("approval-tier");
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getByTestId("tier-every")).toHaveTextContent(
      "Mọi hợp đồng",
    );
    expect(within(rows[1]).getByTestId("tier-amount")).toHaveValue(
      "1.000.000.000",
    );
    expect(within(rows[1]).getByText("Tài chính + chủ hợp đồng")).toBeVisible();
  });

  it("adds a tier and saves the whole list at the version read", async () => {
    let body: Record<string, unknown> = {};
    server.use(
      http.get("*/api/v1/templates/approval-tiers", () => ok(tiers())),
      http.put("*/api/v1/templates/approval-tiers", async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>;
        return ok({ ...tiers(2), tiers: body.tiers });
      }),
    );
    renderPage();
    const user = userEvent.setup();
    await screen.findAllByTestId("approval-tier");
    await user.click(screen.getByTestId("tier-add"));
    const rows = screen.getAllByTestId("approval-tier");
    await user.type(within(rows[2]).getByTestId("tier-amount"), "5000000000");
    await user.click(screen.getByTestId("tiers-save"));
    await waitFor(() =>
      expect(body).toEqual({
        version: 1,
        tiers: [
          { aboveVnd: "0", policies: ALL },
          { aboveVnd: "1000000000", policies: TWO },
          { aboveVnd: "5000000000", policies: TWO },
        ],
      }),
    );
    expect(await screen.findByText("Đã lưu mức duyệt")).toBeInTheDocument();
  });

  it("says why the service refused the tiers", async () => {
    server.use(
      http.get("*/api/v1/templates/approval-tiers", () => ok(tiers())),
      http.put("*/api/v1/templates/approval-tiers", () =>
        HttpResponse.json(
          {
            status: 422,
            code: "UNPROCESSABLE",
            errors: [
              { field: "tiers.1.policies", code: "TIER_LOOSER_THAN_BELOW" },
            ],
          },
          { status: 422 },
        ),
      ),
    );
    renderPage();
    const user = userEvent.setup();
    await screen.findAllByTestId("approval-tier");
    await user.click(screen.getByTestId("tiers-save"));
    expect(
      await screen.findByText(
        "Mức tiền cao hơn không được cho chọn chính sách mà mức thấp hơn không cho.",
      ),
    ).toBeInTheDocument();
  });

  it("removes a tier above the first; the first cannot be removed", async () => {
    server.use(
      http.get("*/api/v1/templates/approval-tiers", () => ok(tiers())),
    );
    renderPage();
    const user = userEvent.setup();
    await screen.findAllByTestId("approval-tier");
    const remove = screen.getAllByRole("button", { name: "Bỏ mức" });
    expect(remove).toHaveLength(1);
    await user.click(remove[0]);
    expect(screen.getAllByTestId("approval-tier")).toHaveLength(1);
  });

  it("is the administrators' screen: a drafter, who only reads the tiers, gets the forbidden page", () => {
    renderPage(["contract-templates:read"]);
    expect(screen.getByTestId("forbidden")).toBeInTheDocument();
  });

  it("tells a company it uses the platform's tiers until it saves its own, then lets it go back", async () => {
    let reset = false;
    let own = false;
    const saved: { version: number }[] = [];
    server.use(
      http.get("*/api/v1/templates/approval-tiers", () =>
        ok({ ...tiers(own ? 1 : 0), id: "B010", inherited: !own }),
      ),
      http.put("*/api/v1/templates/approval-tiers", async ({ request }) => {
        saved.push((await request.json()) as { version: number });
        own = true;
        return ok({ ...tiers(1), id: "B010", inherited: false });
      }),
      http.delete("*/api/v1/templates/approval-tiers", () => {
        reset = true;
        own = false;
        return ok({ ...tiers(0), id: "B010", inherited: true });
      }),
    );
    renderPage();
    const user = userEvent.setup();
    expect(await screen.findByText("Đang dùng mặc định")).toBeInTheDocument();
    expect(screen.queryByTestId("setting-reset")).toBeNull();
    await user.click(screen.getByTestId("tiers-save"));
    expect(
      await screen.findByText("Đã đặt riêng cho công ty"),
    ).toBeInTheDocument();
    // Its first own tiers are saved over the platform's, read as version 0.
    expect(saved).toEqual([expect.objectContaining({ version: 0 })]);
    await user.click(screen.getByTestId("setting-reset"));
    await user.click(
      await screen.findByRole("button", { name: "Về mặc định" }),
    );
    await waitFor(() => expect(reset).toBe(true));
    expect(await screen.findByText("Đang dùng mặc định")).toBeInTheDocument();
  });
});

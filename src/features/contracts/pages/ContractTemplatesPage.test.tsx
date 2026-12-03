import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "antd";
import { renderWithApp, testUser } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";
import type { ContractTemplate } from "../types";
import { ruleSetChoices } from "../lib/templates";
import ContractTemplatesPage from "./ContractTemplatesPage";

const ADMIN = [
  "contract-templates:read",
  "contract-templates:create",
  "contract-templates:update",
  "contract-templates:import",
  "contract-templates:export",
];

const template = (more: Partial<ContractTemplate> = {}): ContractTemplate => ({
  id: "BUYER_FIRST",
  version: 1,
  name: "Bên mua ký trước",
  description: "",
  signerRoles: "CONTRACT_OWNER;SUPPLIER",
  contractType: "GOODS_SUPPLY",
  ruleSetId: "R_GOODS_STD",
  ruleSetVersion: "1.0.0",
  approvalPolicy: "SINGLE_BUYER_APPROVAL",
  valueVnd: "1000000000",
  graceDays: 5,
  penaltyRatePct: "0.10",
  maxPenaltyPct: "8.00",
  active: true,
  ...more,
});

/** Answers GET /templates and records whether retired ones were asked for. */
function serve(rows: ContractTemplate[]) {
  const asked: string[] = [];
  server.use(
    http.get("*/api/v1/templates", ({ request }) => {
      asked.push(new URL(request.url).search);
      return ok({ contractTemplates: rows, workflows: [] });
    }),
  );
  return asked;
}

function renderPage(permissions = ADMIN) {
  return renderWithApp(
    <App>
      <ContractTemplatesPage />
    </App>,
    { path: "/platform/contract-templates", user: testUser({ permissions }) },
  );
}

describe("contract templates", () => {
  it("lists the templates like CodeCash: code, name, type, policy, full VND value, signing order", async () => {
    const asked = serve([
      template(),
      template({
        id: "THREE_PARTY",
        name: "Ba người ký",
        signerRoles: "SUPPLIER;FINANCE_APPROVER;CONTRACT_OWNER",
        active: false,
      }),
    ]);
    renderPage();
    expect(await screen.findAllByText("BUYER_FIRST")).not.toHaveLength(0);
    expect(screen.getAllByText("Cung cấp hàng hoá").length).toBeGreaterThan(0);
    expect(screen.getAllByText("1.000.000.000 ₫").length).toBeGreaterThan(0);
    expect(
      screen.getAllByText(
        "1. Nhà cung cấp → 2. Phê duyệt tài chính → 3. Chủ hợp đồng",
      ).length,
    ).toBeGreaterThan(0);
    expect(screen.getAllByText("Ngừng dùng").length).toBeGreaterThan(0);
    // The administrator also sees the retired templates.
    expect(asked[0]).toBe("?includeInactive=true");
  });

  it("the search keeps the matching templates", async () => {
    serve([template(), template({ id: "THREE_PARTY", name: "Ba người ký" })]);
    renderPage();
    await screen.findAllByText("BUYER_FIRST");
    await userEvent
      .setup()
      .type(screen.getByPlaceholderText("Tìm mã, tên mẫu"), "ba người");
    await waitFor(() =>
      expect(screen.queryAllByText("BUYER_FIRST")).toHaveLength(0),
    );
    expect(screen.getAllByText("THREE_PARTY").length).toBeGreaterThan(0);
  });

  it("adds a template with the default terms, in whole VND", async () => {
    serve([template()]);
    let body: Record<string, unknown> = {};
    server.use(
      http.post("*/api/v1/templates", async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>;
        return ok(template({ id: "SERVICE_DUAL" }), { status: 201 });
      }),
    );
    renderPage();
    const user = userEvent.setup();
    await screen.findAllByText("BUYER_FIRST");
    await user.click(screen.getByRole("button", { name: /Thêm mới/ }));
    const form = await screen.findByTestId("template-form");
    await user.type(within(form).getByTestId("template-code"), "SERVICE_DUAL");
    await user.type(
      within(form).getByTestId("template-name"),
      "Dịch vụ hai cấp",
    );
    await user.click(screen.getByRole("button", { name: /Lưu/ }));
    expect(await screen.findByText("Đã lưu mẫu hợp đồng.")).toBeInTheDocument();
    expect(body).toMatchObject({
      code: "SERVICE_DUAL",
      name: "Dịch vụ hai cấp",
      valueVnd: "1000000000",
      signerRoles: "CONTRACT_OWNER;SUPPLIER",
      active: true,
    });
  });

  it("edits at the version read, never sending the code; the service's refusal is shown", async () => {
    serve([template({ version: 3 })]);
    let body: Record<string, unknown> = {};
    server.use(
      http.patch("*/api/v1/templates/:id", async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>;
        return fail(422, "PENALTY_CAP_EXCEEDS_LEGAL_LIMIT");
      }),
    );
    renderPage();
    const user = userEvent.setup();
    await screen.findAllByText("BUYER_FIRST");
    await user.click(
      screen.getAllByRole("button", { name: /Chỉnh sửa|Sửa/ })[0],
    );
    const cap = await screen.findByTestId("template-cap");
    expect(screen.getByTestId("template-code")).toBeDisabled();
    // One rule set for goods: shown with its pinned version, nothing to choose.
    expect(screen.getByTestId("template-rule-set")).toHaveTextContent(
      "Hàng hoá tiêu chuẩn",
    );
    // What it is for, in plain words, not only a code.
    expect(screen.getByTestId("template-rule-set")).toHaveTextContent(
      "đủ điều kiện chi tiền",
    );
    expect(screen.getByTestId("template-rule-set")).toHaveTextContent(
      "Phiên bản 1.0.0",
    );
    expect(
      screen.queryByRole("combobox", { name: "Bộ luật chấm mốc" }),
    ).toBeNull();
    await user.clear(cap);
    await user.type(cap, "9");
    await user.click(screen.getByRole("button", { name: /Lưu/ }));
    expect(await screen.findByTestId("template-error")).toBeInTheDocument();
    expect(body.version).toBe(3);
    expect(body.maxPenaltyPct).toBe("9");
    expect(body).not.toHaveProperty("code");
  });

  it("a drafter only reads: no add, no edit, no retired templates", async () => {
    const asked = serve([template()]);
    renderPage(["contract-templates:read"]);
    await screen.findAllByText("BUYER_FIRST");
    expect(screen.queryByRole("button", { name: /Thêm mới/ })).toBeNull();
    expect(asked[0]).toBe("");
  });

  it("a user without contract-templates:read gets the forbidden page", () => {
    renderPage([]);
    expect(screen.getByTestId("forbidden")).toBeInTheDocument();
  });

  it("offers the type's standard rule set first, then those in use for that type", () => {
    expect(
      ruleSetChoices("GOODS_SUPPLY", [
        { contractType: "GOODS_SUPPLY", ruleSetId: "R_GOODS_FAST" },
        { contractType: "SERVICES", ruleSetId: "R_SERVICE_STD" },
        { contractType: "GOODS_SUPPLY", ruleSetId: "R_GOODS_STD" },
      ]),
    ).toEqual(["R_GOODS_STD", "R_GOODS_FAST"]);
  });
});

describe("CodeCash's list tools on the templates", () => {
  it("retires a template from the row menu at the version read", async () => {
    serve([template()]);
    let body: Record<string, unknown> = {};
    server.use(
      http.patch("*/api/v1/templates/:id", async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>;
        return ok(template({ active: false, version: 2 }));
      }),
    );
    renderPage();
    const user = userEvent.setup();
    await screen.findAllByText("BUYER_FIRST");
    const more = screen.getAllByRole("button", { name: "Thao tác khác" });
    await user.click(more[0]);
    await user.click(await screen.findByText("Ngừng dùng"));
    await waitFor(() => expect(body).toEqual({ active: false, version: 1 }));
    expect(await screen.findByText("Đã ngừng dùng mẫu.")).toBeInTheDocument();
  });

  it("offers export, import and filters as CodeCash did", async () => {
    serve([template()]);
    renderPage();
    await screen.findAllByText("BUYER_FIRST");
    expect(screen.getByRole("button", { name: /Xuất/ })).toBeEnabled();
    expect(screen.getByRole("button", { name: /Nhập/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Bộ lọc/ })).toBeInTheDocument();
    // The column settings sit beside them on a wide screen; the test renders the phone cards.
  });
});

describe("what a reader of the templates sees", () => {
  it("a contract owner opens a template read-only, and has no add, import or edit", async () => {
    serve([template()]);
    renderPage(["contract-templates:read", "contract-templates:export"]);
    await screen.findAllByText("BUYER_FIRST");
    expect(screen.getByRole("button", { name: /Xuất/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Nhập/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Thêm mới/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Chỉnh sửa" })).toBeNull();
    const user = userEvent.setup();
    await user.click(
      screen.getAllByRole("button", { name: "Xem chi tiết" })[0],
    );
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("Bên mua ký trước");
    expect(dialog).toHaveTextContent("1. Chủ hợp đồng → 2. Nhà cung cấp");
    expect(
      within(dialog).queryByRole("button", { name: /Chỉnh sửa/ }),
    ).toBeNull();
  });
});

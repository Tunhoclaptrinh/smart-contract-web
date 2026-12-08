import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "antd";
import { renderWithApp, testUser } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";
import type { ContractTemplate, Workflow } from "../types";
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
function serve(rows: ContractTemplate[], workflows: Workflow[] = []) {
  const asked: string[] = [];
  server.use(
    http.get("*/api/v1/templates", ({ request }) => {
      asked.push(new URL(request.url).search);
      return ok({ contractTemplates: rows, workflows });
    }),
  );
  return asked;
}

function renderPage(permissions = ADMIN) {
  return renderWithApp(
    <App>
      <ContractTemplatesPage />
    </App>,
    {
      path: "/platform/contract-templates",
      user: testUser({ permissions, organizationId: "OPS" }),
    },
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

  it("a template names its milestone schedule, one of its type's", async () => {
    const workflow = (
      id: string,
      contractType: string,
      name: string,
    ): Workflow => ({
      id,
      version: 1,
      name,
      description: "",
      contractType,
      ruleSetId: "R",
      ruleSetVersion: "1.0.0",
      active: true,
      origin: "SEED",
      stages: [
        {
          sequence: 1,
          type: "SIGNING",
          name: "Ký",
          paymentPercent: "30.00",
          eventTypes: [],
          latePenalty: false,
          offsetDays: 0,
        },
        {
          sequence: 2,
          type: "DELIVERY",
          name: "Giao",
          paymentPercent: "70.00",
          eventTypes: [],
          latePenalty: true,
          offsetDays: 30,
        },
      ],
    });
    serve(
      [template()],
      [
        workflow("WF_GOODS_2STAGE", "GOODS_SUPPLY", "Hàng hoá: 2 đợt"),
        workflow("WF_SERVICE_3STAGE", "SERVICES", "Dịch vụ: 3 đợt"),
      ],
    );
    let body: Record<string, unknown> = {};
    server.use(
      http.patch("*/api/v1/templates/:id", async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>;
        return ok(template({ version: 2, workflowId: "WF_GOODS_2STAGE" }));
      }),
    );
    renderPage();
    const user = userEvent.setup();
    await screen.findAllByText("BUYER_FIRST");
    await user.click(
      screen.getAllByRole("button", { name: /Chỉnh sửa|Sửa/ })[0],
    );
    await user.click(
      await screen.findByRole("combobox", { name: "Mẫu lịch thanh toán" }),
    );
    // Only the goods schedules, each with its instalments.
    expect(
      await screen.findByText("Ký hợp đồng 30% → Giao hàng 70%"),
    ).toBeInTheDocument();
    expect(screen.queryByText("Dịch vụ: 3 đợt")).toBeNull();
    await user.click(screen.getByText("Hàng hoá: 2 đợt"));
    await user.click(screen.getByRole("button", { name: /Lưu/ }));
    await waitFor(() => expect(body.workflowId).toBe("WF_GOODS_2STAGE"));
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
      ruleSetChoices(
        "GOODS_SUPPLY",
        [
          { contractType: "GOODS_SUPPLY", ruleSetId: "R_GOODS_FAST" },
          { contractType: "SERVICES", ruleSetId: "R_SERVICE_STD" },
          { contractType: "GOODS_SUPPLY", ruleSetId: "R_GOODS_STD" },
        ],
        "R_GOODS_STD",
      ),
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

  it("opens a template's change history from the row menu: who, when, which fields", async () => {
    serve([template()]);
    let asked = "";
    server.use(
      http.get("*/api/v1/templates/:id/history", ({ params }) => {
        asked = String(params.id);
        return ok({
          entries: [
            {
              at: "2026-12-05T03:00:00.000Z",
              action: "UPDATE",
              actorId: "u-admin",
              actorName: "Trịnh Hoài Phương",
              actorRole: "SYSTEM_ADMIN",
              changes: [
                { field: "penaltyRatePct", before: "0.10", after: "0.20" },
                { field: "active", before: true, after: false },
              ],
            },
            {
              at: "2026-12-01T03:00:00.000Z",
              action: "SYSTEM_WRITE",
              actorId: "system",
              actorName: "system",
              actorRole: "SYSTEM",
              changes: null,
            },
          ],
        });
      }),
    );
    renderPage();
    const user = userEvent.setup();
    await screen.findAllByText("BUYER_FIRST");
    await user.click(
      screen.getAllByRole("button", { name: "Thao tác khác" })[0],
    );
    await user.click(await screen.findByText("Lịch sử"));
    const drawer = await screen.findByTestId("history-drawer");
    expect(
      await within(drawer).findByText("Trịnh Hoài Phương"),
    ).toBeInTheDocument();
    expect(asked).toBe("BUYER_FIRST");
    expect(within(drawer).getByText("Phạt / ngày (%)")).toBeInTheDocument();
    expect(within(drawer).getByText("0.20")).toBeInTheDocument();
    expect(within(drawer).getByText("Có")).toBeInTheDocument();
    expect(within(drawer).getByText("Không")).toBeInTheDocument();
    // A write logged before fields were kept says so instead of showing nothing.
    expect(within(drawer).getByText(/không kèm chi tiết/)).toBeInTheDocument();
  });

  it("deletes a template made by mistake after asking; a seed template has no delete", async () => {
    serve([
      template(),
      template({ id: "MISTAKE", name: "Mẫu tạo nhầm", origin: "APP" }),
    ]);
    const deleted: string[] = [];
    server.use(
      http.delete("*/api/v1/templates/:id", ({ params }) => {
        deleted.push(String(params.id));
        return new Response(null, { status: 204 });
      }),
    );
    renderPage([...ADMIN, "contract-templates:delete"]);
    const user = userEvent.setup();
    await screen.findAllByText("MISTAKE");
    const more = screen.getAllByRole("button", { name: "Thao tác khác" });
    // The seed template (first row) offers retiring only.
    await user.click(more[0]);
    expect(await screen.findByText("Ngừng dùng")).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: /Xoá/ })).toBeNull();
    await user.keyboard("{Escape}");
    await user.click(more[1]);
    await user.click(await screen.findByRole("menuitem", { name: /Xoá/ }));
    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getAllByText(/Xoá hẳn "Mẫu tạo nhầm"/).length,
    ).toBeGreaterThan(0);
    await user.click(within(dialog).getByRole("button", { name: "Xoá" }));
    await waitFor(() => expect(deleted).toEqual(["MISTAKE"]));
    expect(
      await screen.findByText('Đã xoá "Mẫu tạo nhầm".'),
    ).toBeInTheDocument();
  });

  it("says why a template in use is not deleted", async () => {
    serve([template({ id: "USED", name: "Mẫu đã dùng", origin: "APP" })]);
    server.use(
      http.delete("*/api/v1/templates/:id", () => fail(409, "STILL_IN_USE")),
    );
    renderPage([...ADMIN, "contract-templates:delete"]);
    const user = userEvent.setup();
    await screen.findAllByText("USED");
    await user.click(
      screen.getAllByRole("button", { name: "Thao tác khác" })[0],
    );
    await user.click(await screen.findByRole("menuitem", { name: /Xoá/ }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Xoá" }));
    expect(
      await screen.findByText(/Đang được dùng .* hãy Ngừng dùng/),
    ).toBeInTheDocument();
  });

  it("says so when the history cannot be read", async () => {
    serve([template()]);
    server.use(
      http.get("*/api/v1/templates/:id/history", () => fail(403, "FORBIDDEN")),
    );
    renderPage();
    const user = userEvent.setup();
    await screen.findAllByText("BUYER_FIRST");
    await user.click(
      screen.getAllByRole("button", { name: "Thao tác khác" })[0],
    );
    await user.click(await screen.findByText("Lịch sử"));
    const drawer = await screen.findByTestId("history-drawer");
    await waitFor(() =>
      expect(within(drawer).queryByTestId("history-entry")).toBeNull(),
    );
    expect(
      await within(drawer).findByRole("button", { name: /Thử lại/ }),
    ).toBeInTheDocument();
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

  it("shows the whole bundle of a template: its payment schedule in full", async () => {
    serve(
      [{ ...template(), workflowId: "WF_GOODS_2STAGE" }],
      [
        {
          id: "WF_GOODS_2STAGE",
          version: 1,
          name: "Giao một lần",
          description: "",
          contractType: "GOODS_SUPPLY",
          ruleSetId: "R",
          ruleSetVersion: "1.0.0",
          active: true,
          origin: "SEED",
          stages: [
            {
              sequence: 1,
              type: "SIGNING",
              name: "Ký",
              paymentPercent: "30.00",
              eventTypes: ["SIGNED_CONTRACT"],
              latePenalty: false,
              offsetDays: 0,
            },
            {
              sequence: 2,
              type: "DELIVERY",
              name: "Giao",
              paymentPercent: "70.00",
              eventTypes: ["DELIVERY_NOTE"],
              latePenalty: true,
              offsetDays: 30,
            },
          ],
        },
      ],
    );
    renderPage();
    // What a template holds, said once above the list.
    expect(await screen.findByTestId("templates-bundle")).toHaveTextContent(
      "Mỗi mẫu hợp đồng là một gói",
    );
    await screen.findAllByText("BUYER_FIRST");
    const user = userEvent.setup();
    const menus = screen.getAllByRole("button", { name: /Thao tác khác|More/ });
    await user.click(menus[0]);
    await user.click(await screen.findByText("Xem chi tiết"));
    const schedule = await screen.findByTestId("template-schedule");
    expect(schedule).toHaveTextContent("Giao một lần");
    expect(schedule).toHaveTextContent("Tổng 100%");
    expect(schedule).toHaveTextContent("Ký hợp đồng30%");
    expect(schedule).toHaveTextContent("30 ngày sau ngày bắt đầu");
    expect(schedule).toHaveTextContent("Tính phạt chậm");
  });
});

describe("a company's own templates (ORG_ADMIN)", () => {
  const renderCompany = () =>
    renderWithApp(
      <App>
        <ContractTemplatesPage />
      </App>,
      {
        path: "/platform/contract-templates",
        user: testUser({
          role: "ORG_ADMIN",
          permissions: ADMIN,
          organizationId: "B010",
        }),
      },
    );

  it("tags shared and own templates; only its own opens for editing", async () => {
    serve([
      template({ organizationId: "OPS" }),
      template({
        id: "NOVA_OWN",
        name: "Mẫu riêng Nova",
        organizationId: "B010",
      }),
    ]);
    renderCompany();
    await screen.findAllByText("NOVA_OWN");
    const tags = screen.getAllByTestId("owner-tag");
    expect(tags.map((tag) => tag.textContent)).toEqual([
      "Mẫu chung",
      "Của công ty",
    ]);
    // The shared one opens read-only, its own for editing.
    expect(
      screen.getAllByTestId("table-row-primary").map((b) => b.dataset.tone),
    ).toEqual(["neutral", "primary"]);
  });

  it("copies a shared template into a new one of its own, prefilled", async () => {
    serve([template({ organizationId: "OPS" })]);
    renderCompany();
    const user = userEvent.setup();
    await screen.findAllByText("BUYER_FIRST");
    await user.click(screen.getByRole("button", { name: "Thao tác khác" }));
    await user.click(await screen.findByText("Sao chép thành của công ty"));
    expect(
      await screen.findByText("Sao chép mẫu hợp đồng thành của công ty"),
    ).toBeInTheDocument();
    expect(
      screen.getByDisplayValue("Bên mua ký trước (bản của công ty)"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("template-code")).toHaveValue("");
  });

  it("hides a shared template for its own drafters, and shows a hidden one again", async () => {
    serve([
      template({ organizationId: "OPS" }),
      template({
        id: "THREE_PARTY",
        name: "Ba người ký",
        organizationId: "OPS",
        hidden: true,
      }),
    ]);
    const sent: { id: string; body: unknown }[] = [];
    server.use(
      http.put("*/api/v1/templates/:id/hidden", async ({ request, params }) => {
        const body = (await request.json()) as { hidden: boolean };
        sent.push({ id: String(params.id), body });
        return ok(template({ organizationId: "OPS", hidden: body.hidden }));
      }),
    );
    renderCompany();
    const user = userEvent.setup();
    await screen.findAllByText("THREE_PARTY");
    expect(screen.getByTestId("hidden-tag-THREE_PARTY")).toHaveTextContent(
      "Đã ẩn",
    );
    expect(screen.queryByTestId("hidden-tag-BUYER_FIRST")).toBeNull();

    const more = screen.getAllByRole("button", { name: "Thao tác khác" });
    await user.click(more[0]);
    await user.click(await screen.findByText("Ẩn với công ty"));
    await waitFor(() =>
      expect(sent[0]).toEqual({ id: "BUYER_FIRST", body: { hidden: true } }),
    );
    await user.click(more[1]);
    await user.click(await screen.findByText("Hiện lại cho công ty"));
    await waitFor(() =>
      expect(sent[1]).toEqual({ id: "THREE_PARTY", body: { hidden: false } }),
    );
  });

  it("its own template is retired, not hidden, and can be deleted", async () => {
    serve([
      template({
        id: "NOVA_OWN",
        name: "Mẫu riêng Nova",
        organizationId: "B010",
        origin: "APP",
      }),
    ]);
    renderWithApp(
      <App>
        <ContractTemplatesPage />
      </App>,
      {
        path: "/platform/contract-templates",
        user: testUser({
          role: "ORG_ADMIN",
          permissions: [...ADMIN, "contract-templates:delete"],
          organizationId: "B010",
        }),
      },
    );
    const user = userEvent.setup();
    await screen.findAllByText("NOVA_OWN");
    await user.click(screen.getByRole("button", { name: "Thao tác khác" }));
    expect(
      await screen.findByRole("menuitem", { name: /Xoá/ }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Ẩn với công ty")).toBeNull();
  });
});

describe("the platform's staff (OPS)", () => {
  it("never hide a shared template: they retire it", async () => {
    serve([template({ organizationId: "OPS" })]);
    renderPage();
    const user = userEvent.setup();
    await screen.findAllByText("BUYER_FIRST");
    await user.click(screen.getByRole("button", { name: "Thao tác khác" }));
    expect(await screen.findByText("Ngừng dùng")).toBeInTheDocument();
    expect(screen.queryByText("Ẩn với công ty")).toBeNull();
  });
});

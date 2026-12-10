import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "antd";
import { renderWithApp, testUser } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";
import { stagesTotal } from "../lib/catalog";
import type { ContractTypeRow, Workflow } from "../types";
import ContractTypesPage from "./ContractTypesPage";

/** A description the catalogue accepts: a sentence saying what the row is. */
const DESCRIPTION = "Bên bán lắp đặt và chạy thử thiết bị tại nơi bên mua.";
const type = (more: Partial<ContractTypeRow> = {}): ContractTypeRow => ({
  code: "GOODS_SUPPLY",
  version: 1,
  name: "Cung cấp hàng hoá",
  description: "",
  ruleSetId: "R_GOODS_STD",
  ruleSetVersion: "1.0.0",
  legalProfile: "COMMERCIAL",
  defaultWorkflowId: "WF_GOODS_4STAGE",
  workflowCount: 2,
  active: true,
  origin: "SEED",
  ...more,
});

const workflow = (more: Partial<Workflow> = {}): Workflow => ({
  id: "WF_GOODS_2STAGE",
  version: 1,
  name: "Cung cấp hàng hoá: giao một lần",
  description: "",
  contractType: "GOODS_SUPPLY",
  ruleSetId: "R_GOODS_STD",
  ruleSetVersion: "1.0.0",
  active: true,
  origin: "SEED",
  stages: [
    {
      sequence: 1,
      type: "SIGNING",
      name: "Contract Signing",
      paymentPercent: "30.00",
      eventTypes: ["CONTRACT_SIGNED"],
      latePenalty: false,
      offsetDays: 5,
    },
    {
      sequence: 2,
      type: "ACCEPTANCE",
      name: "Delivery and Acceptance",
      paymentPercent: "70.00",
      eventTypes: ["DELIVERY", "ACCEPTANCE", "INVOICE"],
      latePenalty: true,
      offsetDays: 45,
    },
  ],
  ...more,
});

/** The catalogue the contract service answers: types, rule sets in use, workflows. */
function serveCatalog(types: ContractTypeRow[], workflows: Workflow[]) {
  server.use(
    http.get("*/api/v1/templates/contract-types", () =>
      ok({ contractTypes: types }),
    ),
    http.get("*/api/v1/templates/rule-sets", () =>
      ok({
        ruleSets: [
          {
            ruleSetId: "R_GOODS_STD",
            ruleSetVersion: "1.0.0",
            milestoneTypes: ["ACCEPTANCE", "DELIVERY", "SIGNING", "WARRANTY"],
            milestones: [
              {
                type: "SIGNING",
                name: "Ký hợp đồng",
                eventTypes: ["CONTRACT_SIGNED"],
                latePenalty: false,
                offsetDays: 5,
              },
              {
                type: "DELIVERY",
                name: "Giao hàng",
                eventTypes: ["DELIVERY", "INVOICE"],
                latePenalty: true,
                offsetDays: 30,
              },
              {
                type: "ACCEPTANCE",
                name: "Nghiệm thu",
                eventTypes: ["ACCEPTANCE", "INVOICE"],
                latePenalty: true,
                offsetDays: 45,
              },
            ],
          },
        ],
      }),
    ),
    http.get("*/api/v1/templates", () =>
      ok({ contractTemplates: [], workflows }),
    ),
  );
}

const TYPE_ADMIN = [
  "contract-templates:read",
  "contract-templates:create",
  "contract-templates:update",
];
const WORKFLOW_ADMIN = [
  "milestone-templates:read",
  "milestone-templates:create",
  "milestone-templates:update",
];

describe("stagesTotal", () => {
  it("adds shares as hundredths, ignoring what is not a share", () => {
    expect(
      stagesTotal([{ paymentPercent: "20" }, { paymentPercent: "50.5" }]),
    ).toBe("70.50");
    expect(
      stagesTotal([
        { paymentPercent: "33.33" },
        { paymentPercent: "33,33" },
        { paymentPercent: "33.34" },
      ]),
    ).toBe("100.00");
    expect(stagesTotal([{ paymentPercent: "abc" }, {}])).toBe("0.00");
  });
});

describe("contract types", () => {
  it("lists the types with their rule set and default milestone template", async () => {
    serveCatalog(
      [
        type(),
        type({
          code: "EQUIPMENT_LEASE",
          name: "Thuê thiết bị",
          defaultWorkflowId: null,
          workflowCount: 0,
        }),
      ],
      [
        workflow({
          id: "WF_GOODS_4STAGE",
          name: "Cung cấp hàng hoá: 4 giai đoạn",
        }),
      ],
    );
    renderWithApp(
      <App>
        <ContractTypesPage />
      </App>,
      {
        path: "/platform/contract-types",
        user: testUser({ permissions: TYPE_ADMIN, organizationId: "OPS" }),
      },
    );
    expect(await screen.findAllByText("EQUIPMENT_LEASE")).not.toHaveLength(0);
    expect(
      screen.getAllByText("Cung cấp hàng hoá: 4 giai đoạn").length,
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByText("Chưa có mẫu lịch thanh toán").length,
    ).toBeGreaterThan(0);
  });

  it("adds a type with the code in upper case and the rule set chosen", async () => {
    serveCatalog([type()], []);
    let body: Record<string, unknown> = {};
    server.use(
      http.post("*/api/v1/templates/contract-types", async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>;
        return ok(type({ code: "EQUIPMENT_LEASE", name: "Thuê thiết bị" }), {
          status: 201,
        });
      }),
    );
    renderWithApp(
      <App>
        <ContractTypesPage />
      </App>,
      {
        path: "/platform/contract-types",
        user: testUser({ permissions: TYPE_ADMIN, organizationId: "OPS" }),
      },
    );
    const user = userEvent.setup();
    await screen.findAllByText("GOODS_SUPPLY");
    await user.click(screen.getByRole("button", { name: /Thêm mới/ }));
    const form = await screen.findByTestId("contract-type-form");
    await user.type(
      within(form).getByPlaceholderText("EQUIPMENT_LEASE"),
      "equipment_lease",
    );
    const inputs = within(form).getAllByRole("textbox");
    await user.type(inputs[1], "Thuê thiết bị");
    await user.click(form.querySelector("textarea")!);
    await user.paste(DESCRIPTION);
    await user.click(within(form).getByRole("combobox"));
    await user.click(await screen.findByTitle("R_GOODS_STD · 1.0.0"));
    await user.click(screen.getByRole("button", { name: /Lưu/ }));
    await waitFor(() => expect(body.code).toBe("EQUIPMENT_LEASE"));
    expect(body).toMatchObject({
      name: "Thuê thiết bị",
      ruleSetId: "R_GOODS_STD",
    });
  });

  it("keeps the dialog open with the reason when the code is taken", async () => {
    serveCatalog([type()], []);
    server.use(
      http.post("*/api/v1/templates/contract-types", () =>
        fail(409, "TEMPLATE_CODE_TAKEN"),
      ),
    );
    renderWithApp(
      <App>
        <ContractTypesPage />
      </App>,
      {
        path: "/platform/contract-types",
        user: testUser({ permissions: TYPE_ADMIN, organizationId: "OPS" }),
      },
    );
    const user = userEvent.setup();
    await screen.findAllByText("GOODS_SUPPLY");
    await user.click(screen.getByRole("button", { name: /Thêm mới/ }));
    const form = await screen.findByTestId("contract-type-form");
    await user.type(
      within(form).getByPlaceholderText("EQUIPMENT_LEASE"),
      "GOODS_SUPPLY",
    );
    await user.type(within(form).getAllByRole("textbox")[1], "Lặp");
    await user.click(form.querySelector("textarea")!);
    await user.paste(DESCRIPTION);
    await user.click(within(form).getByRole("combobox"));
    await user.click(await screen.findByTitle("R_GOODS_STD · 1.0.0"));
    await user.click(screen.getByRole("button", { name: /Lưu/ }));
    expect(await screen.findByTestId("contract-type-error")).toHaveTextContent(
      "Mã này đã được dùng.",
    );
  });
});

/** The types page with the rights to manage both the types and their milestone templates. */
function renderTypes() {
  renderWithApp(
    <App>
      <ContractTypesPage />
    </App>,
    {
      path: "/platform/contract-types",
      user: testUser({
        permissions: [...TYPE_ADMIN, ...WORKFLOW_ADMIN],
        organizationId: "OPS",
      }),
    },
  );
}

describe("milestone templates inside a type", () => {
  it("lists the type's templates and marks the one a new draft starts from", async () => {
    serveCatalog(
      [type()],
      [workflow({ id: "WF_GOODS_4STAGE", name: "Bốn giai đoạn" }), workflow()],
    );
    renderTypes();
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("type-workflows-GOODS_SUPPLY"));
    const card = await screen.findByTestId("workflow-WF_GOODS_4STAGE");
    expect(within(card).getByText("Mặc định")).toBeInTheDocument();
    expect(
      within(screen.getByTestId("workflow-WF_GOODS_2STAGE")).queryByText(
        "Mặc định",
      ),
    ).toBeNull();
  });

  it("opens a milestone template's history from its card", async () => {
    serveCatalog(
      [type()],
      [workflow({ id: "WF_GOODS_4STAGE", name: "Bốn giai đoạn" })],
    );
    let asked = "";
    server.use(
      http.get("*/api/v1/templates/workflows/:id/history", ({ params }) => {
        asked = String(params.id);
        return ok({
          entries: [
            {
              at: "2026-12-05T03:00:00.000Z",
              action: "CREATE",
              actorId: "u-admin",
              actorName: "Quản trị",
              actorRole: "SYSTEM_ADMIN",
              changes: [
                { field: "name", before: null, after: "Bốn giai đoạn" },
              ],
            },
          ],
        });
      }),
    );
    renderTypes();
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("type-workflows-GOODS_SUPPLY"));
    const card = await screen.findByTestId("workflow-WF_GOODS_4STAGE");
    await user.click(within(card).getByRole("button", { name: /Lịch sử/ }));
    const drawer = await screen.findByTestId("history-drawer");
    expect(await within(drawer).findByText("Quản trị")).toBeInTheDocument();
    expect(asked).toBe("WF_GOODS_4STAGE");
    expect(within(drawer).getByText("Tạo")).toBeInTheDocument();
    expect(within(drawer).getByText("(trống)")).toBeInTheDocument();
  });

  it("deletes a milestone template made here; the default and seed ones have no delete", async () => {
    serveCatalog(
      [type()],
      [
        workflow({ id: "WF_GOODS_4STAGE", name: "Bốn giai đoạn" }),
        workflow({ id: "WF_GOODS_MISTAKE", name: "Tạo nhầm", origin: "APP" }),
      ],
    );
    const deleted: string[] = [];
    server.use(
      http.delete("*/api/v1/templates/workflows/:id", ({ params }) => {
        deleted.push(String(params.id));
        return new Response(null, { status: 204 });
      }),
    );
    renderWithApp(
      <App>
        <ContractTypesPage />
      </App>,
      {
        path: "/platform/contract-types",
        user: testUser({
          permissions: [
            ...TYPE_ADMIN,
            ...WORKFLOW_ADMIN,
            "milestone-templates:delete",
          ],
          organizationId: "OPS",
        }),
      },
    );
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("type-workflows-GOODS_SUPPLY"));
    const seed = await screen.findByTestId("workflow-WF_GOODS_4STAGE");
    expect(within(seed).queryByRole("button", { name: /Xoá/ })).toBeNull();
    const mine = screen.getByTestId("workflow-WF_GOODS_MISTAKE");
    await user.click(within(mine).getByRole("button", { name: /Xoá/ }));
    const [title] = await screen.findAllByText(/Xoá hẳn "Tạo nhầm"/);
    const dialog = title.closest<HTMLElement>(".ant-modal")!;
    await user.click(within(dialog).getByRole("button", { name: "Xoá" }));
    await waitFor(() => expect(deleted).toEqual(["WF_GOODS_MISTAKE"]));
  });

  it("adds a template by ticking milestones, each starting from the rule set's documents", async () => {
    serveCatalog([type()], [workflow()]);
    let body: Record<string, unknown> = {};
    server.use(
      http.post("*/api/v1/templates/workflows", async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>;
        return ok(workflow({ id: String(body.id) }), { status: 201 });
      }),
    );
    renderTypes();
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("type-workflows-GOODS_SUPPLY"));
    await user.click(await screen.findByTestId("workflow-add"));
    const picker = await screen.findByTestId("milestone-picker");
    await user.click(
      within(picker).getByRole("checkbox", { name: /Nghiệm thu/ }),
    );
    await user.click(
      within(picker).getByRole("checkbox", { name: /Ký hợp đồng/ }),
    );
    const shares = screen.getAllByRole("textbox", { name: "Tỷ lệ" });
    expect(shares).toHaveLength(2);
    await user.type(shares[0], "30");
    await user.type(shares[1], "70");
    expect(screen.getByTestId("workflow-total")).toHaveTextContent(
      "Tổng: 100.00%",
    );
    await user.click(screen.getByRole("button", { name: /Lưu/ }));
    await waitFor(() => expect(body.contractType).toBe("GOODS_SUPPLY"));
    expect(body.stages).toMatchObject([
      {
        sequence: 1,
        type: "SIGNING",
        paymentPercent: "30",
        eventTypes: ["CONTRACT_SIGNED"],
        latePenalty: false,
      },
      {
        sequence: 2,
        type: "ACCEPTANCE",
        paymentPercent: "70",
        eventTypes: ["ACCEPTANCE", "INVOICE"],
        latePenalty: true,
      },
    ]);
  });

  it("adds a new milestone type from the picker and ticks it at once", async () => {
    serveCatalog([type()], [workflow()]);
    let sent: Record<string, unknown> = {};
    server.use(
      http.post("*/api/v1/templates/milestone-types", async ({ request }) => {
        sent = (await request.json()) as Record<string, unknown>;
        return ok(
          {
            id: "R_GOODS_STD:INSTALLATION",
            version: 1,
            type: "INSTALLATION",
            ruleSetId: "R_GOODS_STD",
            name: "Lắp đặt",
            description: "",
            eventTypes: ["ACCEPTANCE"],
            latePenalty: true,
            offsetDays: 40,
            active: true,
            origin: "APP",
          },
          { status: 201 },
        );
      }),
    );
    renderTypes();
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("type-workflows-GOODS_SUPPLY"));
    await user.click(await screen.findByTestId("workflow-add"));
    await user.click(await screen.findByTestId("milestone-type-add"));
    const form = await screen.findByTestId("milestone-type-form");
    await user.type(
      within(form).getByPlaceholderText("INSTALLATION"),
      "installation",
    );
    await user.type(within(form).getByPlaceholderText("Lắp đặt"), "Lắp đặt");
    await user.click(form.querySelector("textarea")!);
    await user.paste(DESCRIPTION);
    await user.click(within(form).getAllByRole("combobox")[0]);
    await user.click(await screen.findByTitle("Biên bản nghiệm thu"));
    const saveButtons = screen.getAllByRole("button", { name: /Lưu/ });
    await user.click(saveButtons[saveButtons.length - 1]);
    await waitFor(() => expect(sent.type).toBe("INSTALLATION"));
    expect(sent).toMatchObject({
      ruleSetId: "R_GOODS_STD",
      name: "Lắp đặt",
      eventTypes: ["ACCEPTANCE"],
    });
    const picker = screen.getByTestId("milestone-picker");
    expect(
      await within(picker).findByRole("checkbox", { name: /Lắp đặt/ }),
    ).toBeChecked();
  });

  it("adds a new milestone type from a stage row's type list and gives that row the type", async () => {
    serveCatalog([type()], [workflow()]);
    server.use(
      http.post("*/api/v1/templates/milestone-types", () =>
        ok(
          {
            id: "R_GOODS_STD:INSTALLATION",
            version: 1,
            type: "INSTALLATION",
            ruleSetId: "R_GOODS_STD",
            name: "Lắp đặt",
            description: "",
            eventTypes: ["ACCEPTANCE"],
            latePenalty: false,
            offsetDays: 40,
            active: true,
            origin: "APP",
          },
          { status: 201 },
        ),
      ),
    );
    renderTypes();
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("type-workflows-GOODS_SUPPLY"));
    const card = await screen.findByTestId("workflow-WF_GOODS_2STAGE");
    await user.click(within(card).getByRole("button", { name: /Chỉnh sửa/ }));
    const stages = await screen.findByTestId("workflow-stages");
    await user.click(
      within(stages).getAllByRole("combobox", {
        name: "Mốc trong danh mục",
      })[1],
    );
    await user.click(await screen.findByTestId("stage-type-add-1"));
    const form = await screen.findByTestId("milestone-type-form");
    await user.type(
      within(form).getByPlaceholderText("INSTALLATION"),
      "installation",
    );
    await user.type(within(form).getByPlaceholderText("Lắp đặt"), "Lắp đặt");
    await user.click(form.querySelector("textarea")!);
    await user.paste(DESCRIPTION);
    await user.click(within(form).getAllByRole("combobox")[0]);
    await user.click(await screen.findByTitle("Biên bản nghiệm thu"));
    const saveButtons = screen.getAllByRole("button", { name: /Lưu/ });
    await user.click(saveButtons[saveButtons.length - 1]);
    await waitFor(() =>
      expect(
        within(stages).getAllByRole("textbox", { name: "Tên giai đoạn" })[1],
      ).toHaveValue("Lắp đặt"),
    );
    const picker = screen.getByTestId("milestone-picker");
    expect(
      within(picker).getByRole("checkbox", { name: /Lắp đặt/ }),
    ).toBeChecked();
  });

  it("adds a document type from a stage row's document list and picks it there", async () => {
    serveCatalog([type()], [workflow()]);
    let sent: Record<string, unknown> = {};
    const added = {
      type: "SITE_REPORT",
      version: 1,
      name: "Biên bản hiện trường",
      description: "",
      side: "SUPPLIER",
      active: true,
      origin: "APP",
    };
    let rows: (typeof added)[] = [];
    server.use(
      http.get("*/api/v1/templates/evidence-types", () =>
        ok({
          evidenceTypes: [
            {
              type: "ACCEPTANCE",
              version: 1,
              name: "Biên bản nghiệm thu",
              description: "",
              side: "BUYER",
              active: true,
              origin: "SEED",
            },
            ...rows,
          ],
        }),
      ),
      http.post("*/api/v1/templates/evidence-types", async ({ request }) => {
        sent = (await request.json()) as Record<string, unknown>;
        rows = [added];
        return ok(added, { status: 201 });
      }),
    );
    renderTypes();
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("type-workflows-GOODS_SUPPLY"));
    const card = await screen.findByTestId("workflow-WF_GOODS_2STAGE");
    await user.click(within(card).getByRole("button", { name: /Chỉnh sửa/ }));
    const stages = await screen.findByTestId("workflow-stages");
    await user.click(
      within(stages).getAllByRole("combobox", { name: "Chứng từ phải nộp" })[0],
    );
    await user.click(await screen.findByTestId("stage-events-0-add"));
    const form = await screen.findByTestId("evidence-type-form");
    await user.type(
      within(form).getByPlaceholderText("SITE_REPORT"),
      "site_report",
    );
    await user.type(
      within(form).getByPlaceholderText("Biên bản hiện trường"),
      "Biên bản hiện trường",
    );
    await user.click(within(form).getByRole("radio", { name: "Nhà cung cấp" }));
    const saveButtons = screen.getAllByRole("button", { name: /Lưu/ });
    await user.click(saveButtons[saveButtons.length - 1]);
    await waitFor(() =>
      expect(sent).toMatchObject({
        type: "SITE_REPORT",
        name: "Biên bản hiện trường",
        side: "SUPPLIER",
      }),
    );
    // A document execution and the decision engine do not know yet is flagged where it is chosen.
    await waitFor(() =>
      expect(screen.queryByTestId("evidence-type-form")).toBeNull(),
    );
    await user.click(
      within(stages).getAllByRole("combobox", { name: "Chứng từ phải nộp" })[0],
    );
    expect(
      (await screen.findAllByText("Biên bản hiện trường · Chưa được chấm"))
        .length,
    ).toBeGreaterThan(0);
    await user.keyboard("{Escape}");
    // The workflow is saved with the new document on the first stage.
    let saved: { stages?: { eventTypes: string[] }[] } = {};
    server.use(
      http.patch("*/api/v1/templates/workflows/:id", async ({ request }) => {
        saved = (await request.json()) as typeof saved;
        return ok(workflow());
      }),
    );
    await waitFor(() =>
      expect(screen.queryByTestId("evidence-type-form")).toBeNull(),
    );
    await user.click(screen.getByRole("button", { name: /Lưu/ }));
    await waitFor(() =>
      expect(saved.stages?.[0].eventTypes).toContain("SITE_REPORT"),
    );
  });

  it("shows the running total and the service's reason when the stages are refused", async () => {
    serveCatalog([type()], [workflow()]);
    server.use(
      http.patch("*/api/v1/templates/workflows/:id", () =>
        fail(422, "PAYMENT_PERCENT_TOTAL"),
      ),
    );
    renderTypes();
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("type-workflows-GOODS_SUPPLY"));
    const card = await screen.findByTestId("workflow-WF_GOODS_2STAGE");
    await user.click(within(card).getByRole("button", { name: /Chỉnh sửa/ }));
    expect(await screen.findByTestId("workflow-total")).toHaveTextContent(
      "Tổng: 100.00%",
    );
    const share = screen.getAllByRole("textbox", { name: "Tỷ lệ" })[1];
    await user.clear(share);
    await user.type(share, "60");
    expect(screen.getByTestId("workflow-total")).toHaveTextContent(
      "Tổng: 90.00%",
    );
    await user.click(screen.getByRole("button", { name: /Lưu/ }));
    expect(await screen.findByTestId("workflow-error")).toHaveTextContent(
      "Tổng tỷ lệ các giai đoạn phải đúng 100%.",
    );
  });
});

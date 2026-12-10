import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "antd";
import { HttpResponse } from "msw";
import { Route, Routes } from "react-router-dom";
import { renderWithApp, testUser } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";
import type { Contract, ContractTemplate } from "../types";
import { ApiError } from "@scw/api-client";
import ContractDraftPage from "./ContractDraftPage";

// The document beside the form is rendered by the service (POST /contracts/samples).
beforeEach(() => {
  server.use(
    http.post(
      "*/api/v1/contracts/samples",
      () =>
        new HttpResponse(new Uint8Array([37, 80, 68, 70]), {
          headers: { "Content-Type": "application/pdf" },
        }),
    ),
  );
});

const upload = vi.hoisted(() =>
  vi.fn(async (_id: string, file: File, _purpose: string) => ({
    id: "doc-1",
    name: file.name,
    kind: "PDF" as const,
    size: file.size,
  })),
);
vi.mock("../api", async (original) => ({
  ...(await original<typeof import("../api")>()),
  uploadContractFile: upload,
}));

// pdf.js does not run in jsdom: the contract file's text and the page beside the review are faked.
vi.mock("../lib/pdf-text", () => ({
  readPdfText: () =>
    Promise.resolve([
      { page: 1, text: "Giá trị hợp đồng là 750.000.000 đồng." },
    ]),
}));
vi.mock("../components/PdfQuote", () => ({ PdfQuote: () => null }));

/** Pastes the text in one event: typing every character re-renders the whole contract preview. */
async function enter(
  user: ReturnType<typeof userEvent.setup>,
  field: HTMLElement,
  text: string,
) {
  await user.click(field);
  await user.paste(text);
}

const DRAFTER = ["contracts:read", "contracts:draft-write"];

/** The save button of step 1: the last of the form footer (cancel, then save). */
const saveTerms = () =>
  within(screen.getByTestId("terms-footer")).getAllByRole("button").at(-1)!;

const template: ContractTemplate = {
  id: "BUYER_FIRST",
  version: 3,
  name: "Bên mua ký trước",
  signerRoles: "CONTRACT_OWNER;SUPPLIER",
  contractType: "GOODS_SUPPLY",
  approvalPolicy: "SINGLE_BUYER_APPROVAL",
  valueVnd: "1000000000",
  graceDays: 5,
  penaltyRatePct: "0.10",
  maxPenaltyPct: "8.00",
  active: true,
};

const contract = (overrides: Partial<Contract> = {}): Contract => ({
  id: "B010-2026-0001",
  code: "B010-2026-0001",
  title: "Cung cấp máy chủ",
  state: "DRAFT",
  type: "GOODS_SUPPLY",
  organizationId: "B010",
  supplierId: "S015",
  valueVnd: "1000000000",
  startDate: "2026-12-01",
  endDate: "2027-06-30",
  version: 2,
  updatedAt: "2026-11-29T10:00:00.000Z",
  templateId: "BUYER_FIRST",
  templateVersion: 3,
  workflowTemplate: "WF_GOODS_4STAGE",
  reviewerId: null,
  approvalPolicy: "SINGLE_BUYER_APPROVAL",
  legalProfile: "COMMERCIAL",
  graceDays: 5,
  penaltyRatePct: "0.10",
  maxPenaltyPct: "8.00",
  paymentTermDays: 30,
  latePaymentRatePct: "10.00",
  signers: [],
  milestones: [
    {
      sequence: 1,
      type: "SIGNING",
      name: "Contract Signing",
      paymentPercent: "40.00",
      plannedVnd: "400000000",
      dueDate: "2026-12-12",
      eventTypes: ["CONTRACT_SIGNED"],
      latePenalty: false,
      approval: "CONTRACT",
      source: "WORKFLOW",
    },
    {
      sequence: 2,
      type: "DELIVERY",
      name: "Goods Delivery",
      paymentPercent: "60.00",
      plannedVnd: "600000000",
      dueDate: "2027-03-12",
      eventTypes: ["DELIVERY"],
      latePenalty: true,
      approval: "CONTRACT",
      source: "WORKFLOW",
    },
  ],
  members: [{ userId: "u-owner", party: "BUYER", role: "CONTRACT_OWNER" }],
  confirmations: [],
  changeRequest: null,
  cancelReason: null,
  activatedAt: null,
  createdAt: "2026-11-29T10:00:00.000Z",
  ...overrides,
});

function serveTemplates() {
  server.use(
    http.get("*/api/v1/templates", () =>
      ok({ contractTemplates: [template], workflows: [] }),
    ),
  );
}

function serveContract(data: Contract) {
  server.use(http.get("*/api/v1/contracts/:id", () => ok(data)));
}

/** Step 3's last look: ticks that the terms were checked (once), then sends to sign. */
async function sendToSign(user: ReturnType<typeof userEvent.setup>) {
  const box = await screen.findByRole("checkbox", { name: /đối chiếu/ });
  if (!(box as HTMLInputElement).checked) await user.click(box);
  await user.click(screen.getByTestId("members-submit"));
}

function renderDraft(path = "/contracts/new", permissions = DRAFTER) {
  // The app's antd <App> gives the page its message API.
  return renderWithApp(
    <App>
      <Routes>
        <Route path="/contracts/new" element={<ContractDraftPage />} />
        <Route path="/contracts" element={<div data-testid="list-page" />} />
        <Route
          path="/contracts/:id"
          element={<div data-testid="review-page" />}
        />
        <Route
          path="/contracts/:id/sign-positions"
          element={<div data-testid="positions-page" />}
        />
      </Routes>
    </App>,
    { path, user: testUser({ permissions }) },
  );
}

describe("drafting a contract", () => {
  it("creates the draft from the template's terms and moves to the milestones", async () => {
    serveTemplates();
    let body: Record<string, unknown> = {};
    server.use(
      http.post("*/api/v1/contracts", async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>;
        serveContract(contract());
        return ok(contract(), { status: 201 });
      }),
    );
    renderDraft();
    const user = userEvent.setup();
    await enter(
      user,
      await screen.findByTestId("terms-title"),
      "Cung cấp máy chủ",
    );
    await enter(user, screen.getByTestId("terms-supplier"), "S015");
    await user.click(saveTerms());
    expect(await screen.findByTestId("milestones-submit")).toBeInTheDocument();
    expect(body).toMatchObject({
      templateId: "BUYER_FIRST",
      templateVersion: 3,
      title: "Cung cấp máy chủ",
      supplierId: "S015",
      type: "GOODS_SUPPLY",
      valueVnd: "1000000000",
      maxPenaltyPct: "8.00",
      paymentTermDays: 30,
      latePaymentRatePct: "10.00",
    });
    expect(String(body.startDate)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("the sample button fills the empty fields only, and the PDF beside the form follows", async () => {
    serveTemplates();
    const bodies: Record<string, unknown>[] = [];
    server.use(
      http.post("*/api/v1/contracts/samples", async ({ request }) => {
        bodies.push((await request.json()) as Record<string, unknown>);
        return new HttpResponse(new Uint8Array([37, 80, 68, 70]), {
          headers: { "Content-Type": "application/pdf" },
        });
      }),
    );
    renderDraft();
    const user = userEvent.setup();
    await enter(user, await screen.findByTestId("terms-title"), "Tên của tôi");
    await user.click(screen.getByTestId("demo-fill"));
    // A typed title is kept; the empty value is filled and sent for the document.
    expect(screen.getByTestId("terms-title")).toHaveValue("Tên của tôi");
    await waitFor(
      () =>
        expect(bodies.at(-1)).toMatchObject({
          language: "vi",
          title: "Tên của tôi",
          type: "GOODS_SUPPLY",
          valueVnd: "1000000000",
        }),
      { timeout: 3000 },
    );
  });

  it("falls back to the text of the terms when the PDF cannot be rendered", async () => {
    serveTemplates();
    server.use(
      http.post("*/api/v1/contracts/samples", () =>
        fail(500, "INTERNAL_ERROR"),
      ),
    );
    renderDraft();
    const user = userEvent.setup();
    await enter(user, await screen.findByTestId("terms-title"), "Tên của tôi");
    await user.click(screen.getByTestId("demo-fill"));
    expect(
      await screen.findByTestId("contract-preview", {}, { timeout: 3000 }),
    ).toHaveTextContent("1.000.000.000 đồng");
    expect(screen.getByText("Không xem trước được tài liệu.")).toBeVisible();
  });

  it("shows the value grouped and sends the digits as whole VND", async () => {
    serveTemplates();
    let body: Record<string, unknown> = {};
    server.use(
      http.post("*/api/v1/contracts", async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>;
        return ok(contract(), { status: 201 });
      }),
    );
    renderDraft();
    const user = userEvent.setup();
    const value = await screen.findByTestId("terms-value");
    expect(value).toHaveValue("1.000.000.000");
    await user.clear(value);
    await enter(user, value, "950500000");
    expect(value).toHaveValue("950.500.000");
    await enter(user, screen.getByTestId("terms-title"), "X");
    await enter(user, screen.getByTestId("terms-supplier"), "S015");
    await user.click(saveTerms());
    await waitFor(() => expect(body.valueVnd).toBe("950500000"));
  });

  it("follows the administrator's approval tiers before sending", async () => {
    serveTemplates();
    let posted = false;
    server.use(
      http.get("*/api/v1/templates/approval-tiers", () =>
        ok({
          id: "DEFAULT",
          version: 2,
          updatedAt: null,
          tiers: [
            {
              aboveVnd: "0",
              policies: [
                "AUTO_IF_ALL_CONDITIONS",
                "SINGLE_BUYER_APPROVAL",
                "DUAL_APPROVAL",
                "FINANCE_PLUS_OWNER",
              ],
            },
            {
              aboveVnd: "500000000",
              policies: ["DUAL_APPROVAL", "FINANCE_PLUS_OWNER"],
            },
          ],
        }),
      ),
      http.post("*/api/v1/contracts", () => {
        posted = true;
        return ok(contract(), { status: 201 });
      }),
    );
    renderDraft();
    const user = userEvent.setup();
    const value = await screen.findByTestId("terms-value");
    await user.clear(value);
    // 800 million is under the default line but above this administrator's 500 million.
    await enter(user, value, "800000000");
    expect(
      await screen.findByText(
        /chỉ được chọn: Chủ hợp đồng \+ duyệt cấp 2, Tài chính \+ chủ hợp đồng/,
      ),
    ).toBeVisible();
    await enter(user, screen.getByTestId("terms-title"), "X");
    await enter(user, screen.getByTestId("terms-supplier"), "S015");
    await user.click(saveTerms());
    expect(
      await screen.findByText(/cần chính sách duyệt chặt hơn/),
    ).toBeVisible();
    expect(posted).toBe(false);
  });

  it("warns before sending a penalty cap above the legal 8% (BR-A05)", async () => {
    serveTemplates();
    let posted = false;
    server.use(
      http.post("*/api/v1/contracts", () => {
        posted = true;
        return ok(contract());
      }),
    );
    renderDraft();
    const user = userEvent.setup();
    await enter(user, await screen.findByTestId("terms-title"), "X");
    await enter(user, screen.getByTestId("terms-supplier"), "S015");
    const cap = screen.getByTestId("terms-max-penalty");
    await user.clear(cap);
    await enter(user, cap, "9");
    await user.click(saveTerms());
    expect(await screen.findByText(/vượt mức luật định/)).toBeInTheDocument();
    expect(
      within(screen.getByTestId("terms-form")).getByText(/Điều 301/),
    ).toBeInTheDocument();
    expect(posted).toBe(false);
  });

  it("flags a term below the company's standard terms as the drafter types, without blocking", async () => {
    serveTemplates();
    server.use(
      http.get("*/api/v1/templates/term-standards", () =>
        ok({
          id: "B010",
          version: 1,
          updatedAt: null,
          standards: [
            {
              field: "maxPenaltyPct",
              standard: "8.00",
              fallback: "5.00",
              note: "Tham khảo pháp chế.",
            },
          ],
        }),
      ),
    );
    renderDraft();
    const cap = await screen.findByTestId("terms-max-penalty");
    const user = userEvent.setup();
    await user.clear(cap);
    await enter(user, cap, "6");
    expect(
      await screen.findByText("Cần xem xét: chuẩn công ty là từ 8,00 %."),
    ).toBeInTheDocument();
    await user.clear(cap);
    await enter(user, cap, "4");
    expect(
      await screen.findByText(
        "Không chấp nhận theo chuẩn công ty (từ 8,00 %).",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("Tham khảo pháp chế.")).toBeInTheDocument();
    // One click takes the company's standard position.
    await user.click(screen.getByTestId("term-use-standard-maxPenaltyPct"));
    expect(cap).toHaveValue("8.00");
    await waitFor(() =>
      expect(screen.queryByTestId("term-help-maxPenaltyPct")).toBeNull(),
    );
  });

  it("marks every field the service refused", async () => {
    serveTemplates();
    server.use(
      http.post("*/api/v1/contracts", () =>
        HttpResponse.json(
          {
            status: 422,
            code: "INVALID_SUPPLIER",
            errors: [{ field: "supplierId", code: "INVALID_SUPPLIER" }],
          },
          { status: 422 },
        ),
      ),
    );
    renderDraft();
    const user = userEvent.setup();
    await enter(user, await screen.findByTestId("terms-title"), "X");
    await enter(user, screen.getByTestId("terms-supplier"), "B010");
    await user.click(saveTerms());
    expect(await screen.findByTestId("draft-error")).toHaveTextContent(
      "công ty khác với bên mua",
    );
    expect(
      screen.getAllByText(/công ty khác với bên mua/).length,
    ).toBeGreaterThan(1);
  });

  it("keeps unsaved input across a reload and can discard it", async () => {
    serveTemplates();
    localStorage.setItem(
      "scw.contractDraft.u-owner",
      JSON.stringify({ title: "Nhập dở", supplierId: "S015" }),
    );
    renderDraft();
    expect(await screen.findByTestId("terms-title")).toHaveValue("Nhập dở");
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Bỏ nội dung nhập dở" }));
    await waitFor(() =>
      expect(screen.getByTestId("terms-title")).toHaveValue(""),
    );
    expect(localStorage.getItem("scw.contractDraft.u-owner")).toBeNull();
  });
});

describe("guards of a new draft", () => {
  it("a step in the address without a draft opens the terms", async () => {
    serveTemplates();
    renderDraft("/contracts/new?step=2");
    expect(await screen.findByTestId("terms-title")).toBeInTheDocument();
  });

  it("never sends a template that is no longer offered", async () => {
    serveTemplates();
    let posted = false;
    server.use(
      http.post("*/api/v1/contracts", () => {
        posted = true;
        return ok(contract());
      }),
    );
    localStorage.setItem(
      "scw.contractDraft.u-owner",
      JSON.stringify({ templateId: "RETIRED", title: "X", supplierId: "S015" }),
    );
    renderDraft();
    await screen.findByTestId("terms-footer");
    await userEvent.setup().click(saveTerms());
    expect(await screen.findByTestId("draft-error")).toHaveTextContent(
      "Mẫu hợp đồng không còn dùng được",
    );
    expect(posted).toBe(false);
  });
});

describe("editing a saved draft", () => {
  it("saves the milestones of the version read and shows the split", async () => {
    serveTemplates();
    serveContract(contract());
    let body: { version?: number; milestones?: { paymentPercent: string }[] } =
      {};
    server.use(
      http.put("*/api/v1/contracts/:id/milestones", async ({ request }) => {
        body = (await request.json()) as typeof body;
        return ok(contract({ version: 3 }));
      }),
    );
    renderDraft("/contracts/new?draft=B010-2026-0001&step=1");
    const user = userEvent.setup();
    const share = await screen.findByLabelText("Tỷ lệ (%) 1");
    await user.clear(share);
    await enter(user, share, "30");
    expect(screen.getByTestId("milestone-total")).toHaveTextContent("90");
    // The old amount of a changed share is not shown: the service prices it on save.
    expect(screen.getByTestId("amount-on-save")).toHaveTextContent(
      "Tính lại khi lưu",
    );
    await user.click(screen.getByTestId("milestones-submit"));
    await screen.findByTestId("members-submit");
    expect(body.version).toBe(2);
    expect(body.milestones?.[0].paymentPercent).toBe("30");
  });

  it("adds a milestone of the rule set and removes one, flagged as differing from the template", async () => {
    serveTemplates();
    serveContract(contract({ ruleSetId: "R_GOODS_STD" }));
    let body: { milestones?: Record<string, unknown>[] } = {};
    server.use(
      http.get("*/api/v1/templates/milestone-types", () =>
        ok({
          milestoneTypes: [
            {
              id: "R_GOODS_STD:WARRANTY",
              version: 1,
              type: "WARRANTY",
              ruleSetId: "R_GOODS_STD",
              name: "Bảo hành",
              description: "",
              eventTypes: ["WARRANTY_COMPLETED"],
              latePenalty: true,
              offsetDays: 180,
              active: true,
              origin: "SEED",
            },
          ],
        }),
      ),
      http.put("*/api/v1/contracts/:id/milestones", async ({ request }) => {
        body = (await request.json()) as typeof body;
        return ok(contract({ version: 3 }));
      }),
    );
    renderDraft("/contracts/new?draft=B010-2026-0001&step=1");
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("milestone-remove-1"));
    expect(screen.getByTestId("milestone-deviation")).toHaveTextContent(
      /Bỏ: .*Ký hợp đồng/,
    );
    await user.click(screen.getByTestId("milestone-add"));
    await user.click(await screen.findByTitle("Bảo hành"));
    expect(screen.getByTestId("milestone-deviation")).toHaveTextContent(
      "Thêm: Bảo hành",
    );
    // The single remaining one and the new one: shares of 60 and 40.
    const share = screen.getByLabelText("Tỷ lệ (%) 2");
    await user.clear(share);
    await enter(user, share, "40");
    expect(screen.getByTestId("milestone-total")).toHaveTextContent("100");
    await user.click(screen.getByTestId("milestones-submit"));
    await screen.findByTestId("members-submit");
    expect(body.milestones).toEqual([
      expect.objectContaining({ sequence: 2, paymentPercent: "60.00" }),
      expect.objectContaining({
        type: "WARRANTY",
        paymentPercent: "40",
        eventTypes: ["WARRANTY_COMPLETED"],
      }),
    ]);
    expect(body.milestones?.[1]).not.toHaveProperty("sequence");
  });

  it('adds a "Mốc khác" the drafter names, always approved by a person', async () => {
    serveTemplates();
    serveContract(contract({ ruleSetId: "R_GOODS_STD" }));
    let body: { milestones?: Record<string, unknown>[] } = {};
    server.use(
      http.get("*/api/v1/templates/milestone-types", () =>
        ok({
          milestoneTypes: [
            {
              id: "R_GOODS_STD:OTHER",
              version: 1,
              type: "OTHER",
              ruleSetId: "R_GOODS_STD",
              name: "Mốc khác",
              description: "",
              eventTypes: ["ACCEPTANCE"],
              latePenalty: false,
              offsetDays: 3650,
              active: true,
              origin: "SEED",
            },
          ],
        }),
      ),
      http.put("*/api/v1/contracts/:id/milestones", async ({ request }) => {
        body = (await request.json()) as typeof body;
        return ok(contract({ version: 3 }));
      }),
    );
    renderDraft("/contracts/new?draft=B010-2026-0001&step=1");
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("milestone-add"));
    await user.click(await screen.findByTitle("Mốc khác"));
    expect(screen.getByTestId("milestone-deviation")).toHaveTextContent(
      "Mốc khác (chưa đặt tên)",
    );
    await user.type(
      screen.getByLabelText("Tên mốc 3"),
      "Lắp đặt tại công trường",
    );
    expect(screen.getByTestId("milestone-deviation")).toHaveTextContent(
      "Thêm: Lắp đặt tại công trường",
    );
    await user.type(
      screen.getByLabelText("Yêu cầu chứng từ 3"),
      "Có chữ ký kỹ thuật hai bên, kèm ảnh",
    );
    // Its approval cannot be switched off.
    expect(screen.getByLabelText("Cần duyệt 3")).toBeDisabled();
    expect(screen.getByLabelText("Cần duyệt 3")).toBeChecked();
    const first = screen.getByLabelText("Tỷ lệ (%) 1");
    await user.clear(first);
    await enter(user, first, "30");
    const custom = screen.getByLabelText("Tỷ lệ (%) 3");
    await user.clear(custom);
    await enter(user, custom, "10");
    await user.click(screen.getByTestId("milestones-submit"));
    await screen.findByTestId("members-submit");
    expect(body.milestones?.[2]).toMatchObject({
      type: "OTHER",
      name: "Lắp đặt tại công trường",
      approval: "CONTRACT",
      evidenceNote: "Có chữ ký kỹ thuật hai bên, kèm ảnh",
    });
    expect(body.milestones?.[0]).not.toHaveProperty("name");
  });

  describe("applying the milestones read from the contract file", () => {
    const type = (code: string, name: string, eventTypes: string[]) => ({
      id: `R_GOODS_STD:${code}`,
      version: 1,
      type: code,
      ruleSetId: "R_GOODS_STD",
      name,
      description: "",
      eventTypes,
      latePenalty: code !== "SIGNING",
      offsetDays: 0,
      active: true,
      origin: "SEED",
    });
    const suggestion = (
      sequence: number,
      code: string,
      paymentPercent: string,
      dueDate: string | null,
    ) => ({
      sequence,
      type: code,
      name: "",
      paymentPercent,
      dueDate,
      dueText: dueDate ? null : "khi hai bên thống nhất",
      evidenceNote: null,
      confidence: "high",
      reason: "",
      quote: `Đợt ${sequence}`,
      page: 1,
      problems: dueDate ? [] : ["DUE_DATE_MISSING"],
    });

    /** Serves the draft, its rule set and what the file says; counts the milestone saves. */
    function serveReading(secondDue: string | null) {
      serveTemplates();
      serveContract(contract({ ruleSetId: "R_GOODS_STD" }));
      const puts: { version: number; milestones: { dueDate: string }[] }[] = [];
      server.use(
        http.get("*/api/v1/templates/milestone-types", () =>
          ok({
            milestoneTypes: [
              type("SIGNING", "Ký hợp đồng", ["CONTRACT_SIGNED"]),
              type("DELIVERY", "Giao hàng", ["DELIVERY"]),
            ],
          }),
        ),
        http.post("*/api/v1/contracts/milestone-suggestions", () =>
          ok({
            terms: {
              title: "Cung cấp máy chủ",
              valueVnd: "1000000000",
              valueQuote: null,
              startDate: null,
              endDate: null,
              periodQuote: null,
              problems: [],
            },
            milestones: [
              suggestion(1, "SIGNING", "30", "2026-12-20"),
              suggestion(2, "DELIVERY", "70", secondDue),
            ],
            totalPercent: "100",
            problems: [],
            model: "gpt-4o-mini",
          }),
        ),
        http.put("*/api/v1/contracts/:id/milestones", async ({ request }) => {
          puts.push((await request.json()) as (typeof puts)[number]);
          return ok(contract({ version: 3, ruleSetId: "R_GOODS_STD" }));
        }),
      );
      return puts;
    }

    async function readAndApply(user: ReturnType<typeof userEvent.setup>) {
      await screen.findByTestId("milestones-submit");
      await user.upload(
        screen.getByTestId("milestones-suggest-file"),
        new File(["%PDF"], "hop-dong.pdf", { type: "application/pdf" }),
      );
      await screen.findByTestId("milestones-suggest-table");
      await user.click(
        screen.getByRole("checkbox", { name: "Xác nhận mốc 1" }),
      );
      await user.click(
        screen.getByRole("checkbox", { name: "Xác nhận mốc 2" }),
      );
      await user.click(screen.getByTestId("milestones-suggest-apply"));
    }

    it("saves the rows at once, in one request, when every milestone has its date", async () => {
      const puts = serveReading("2027-03-01");
      renderDraft("/contracts/new?draft=B010-2026-0001&step=1");
      await readAndApply(userEvent.setup());
      expect(
        await screen.findByText(
          "Đã áp dụng và lưu các mốc từ file; số tiền đã tính lại.",
        ),
      ).toBeInTheDocument();
      expect(puts).toHaveLength(1);
      expect(puts[0].version).toBe(2);
      expect(puts[0].milestones.map((m) => m.dueDate)).toEqual([
        "2026-12-20",
        "2027-03-01",
      ]);
      // The drafter stays on the milestones.
      expect(screen.getByTestId("milestones-submit")).toBeInTheDocument();
    });

    it("waits for the drafter when a milestone has no date: nothing is saved, its date stays empty", async () => {
      const puts = serveReading(null);
      renderDraft("/contracts/new?draft=B010-2026-0001&step=1");
      await readAndApply(userEvent.setup());
      expect(
        await screen.findByText(
          "Đã thay bảng mốc bằng các mốc trong hợp đồng. Kiểm lại hạn, chứng từ rồi bấm Lưu các mốc.",
        ),
      ).toBeInTheDocument();
      expect(screen.getByLabelText("Tỷ lệ (%) 1")).toHaveValue("30");
      expect(screen.getByLabelText("Tỷ lệ (%) 2")).toHaveValue("70");
      expect(screen.getByLabelText("Hạn 1")).toHaveValue("20/12/2026");
      expect(screen.getByLabelText("Hạn 2")).toHaveValue("");
      expect(
        screen.queryByText(
          "Đã áp dụng và lưu các mốc từ file; số tiền đã tính lại.",
        ),
      ).toBeNull();
      expect(puts).toHaveLength(0);
    });
  });

  it("shows the split problem the service found (BR-A03)", async () => {
    serveTemplates();
    serveContract(contract());
    server.use(
      http.put("*/api/v1/contracts/:id/milestones", () =>
        HttpResponse.json(
          {
            status: 422,
            code: "PAYMENT_SPLIT_INVALID",
            errors: [{ field: "milestones", code: "PAYMENT_SPLIT_INVALID" }],
          },
          { status: 422 },
        ),
      ),
    );
    renderDraft("/contracts/new?draft=B010-2026-0001&step=1");
    await userEvent
      .setup()
      .click(await screen.findByTestId("milestones-submit"));
    expect(
      (await screen.findAllByText(/tổng đúng 100,00%/)).length,
    ).toBeGreaterThan(0);
  });

  it("shows the saved terms before sending, and allows sending only once the drafter ticks them", async () => {
    serveTemplates();
    serveContract(contract());
    renderDraft("/contracts/new?draft=B010-2026-0001&step=2");
    const review = await screen.findByTestId("send-review");
    expect(screen.getByText("Xem lại trước khi gửi ký")).toBeInTheDocument();
    expect(review).toHaveTextContent("1.000.000.000");
    expect(screen.getByTestId("members-submit")).toBeDisabled();
    await userEvent
      .setup()
      .click(screen.getByRole("checkbox", { name: /đối chiếu/ }));
    expect(screen.getByTestId("members-submit")).toBeEnabled();
    // One bar for the whole way into force: the three drafting steps, then signing's three.
    expect(screen.getByTestId("journey-steps")).toHaveTextContent("Vị trí ký");
  });

  it("saves the members, then the signers (version also in If-Match), then goes straight to signing", async () => {
    serveTemplates();
    serveContract(contract());
    const calls: {
      method: string;
      version: number;
      action?: string;
      ifMatch?: string | null;
    }[] = [];
    server.use(
      http.put("*/api/v1/contracts/:id/members", async ({ request }) => {
        const body = (await request.json()) as { version: number };
        calls.push({ method: "PUT", version: body.version });
        return ok(contract({ version: 3 }));
      }),
      http.patch("*/api/v1/contracts/:id", async ({ request }) => {
        const body = (await request.json()) as { version: number };
        calls.push({
          method: "PATCH",
          version: body.version,
          ifMatch: request.headers.get("if-match"),
        });
        return ok(contract({ version: 4 }));
      }),
      http.post("*/api/v1/contracts/:id/transitions", async ({ request }) => {
        const body = (await request.json()) as {
          version: number;
          action: string;
        };
        calls.push({ method: "POST", ...body });
        return ok(contract({ version: 4, state: "AGREED" }));
      }),
    );
    renderDraft("/contracts/new?draft=B010-2026-0001&step=2");
    await sendToSign(userEvent.setup());
    await waitFor(() => expect(calls).toHaveLength(3));
    expect(calls).toEqual([
      { method: "PUT", version: 2 },
      // The version read travels in the body and in If-Match, as the service's ETag writes it.
      { method: "PATCH", version: 3, ifMatch: 'W/"B010-2026-0001:3"' },
      { method: "POST", version: 4, action: "SEND_TO_SIGN" },
    ]);
    // The finished draft goes on to its signature positions.
    expect(await screen.findByTestId("positions-page")).toBeInTheDocument();
  });

  it("stays on the step with what blocks signing when the draft is not ready", async () => {
    serveTemplates();
    serveContract(contract());
    server.use(
      http.put("*/api/v1/contracts/:id/members", () =>
        ok(contract({ version: 3 })),
      ),
      http.patch("*/api/v1/contracts/:id", () => ok(contract({ version: 4 }))),
      http.post("*/api/v1/contracts/:id/transitions", () =>
        fail(422, "SIGNER_COUNT"),
      ),
    );
    renderDraft("/contracts/new?draft=B010-2026-0001&step=2");
    await sendToSign(userEvent.setup());
    expect(await screen.findByTestId("draft-error")).toHaveTextContent(
      "Cần từ 1 đến 4 người ký.",
    );
    expect(screen.queryByTestId("positions-page")).not.toBeInTheDocument();
  });

  it("stays on the step when the service refuses the members", async () => {
    serveTemplates();
    serveContract(contract());
    let later = 0;
    server.use(
      http.put("*/api/v1/contracts/:id/members", () =>
        fail(409, "VERSION_CONFLICT"),
      ),
      http.patch("*/api/v1/contracts/:id", () => {
        later += 1;
        return ok(contract({ version: 4 }));
      }),
      http.post("*/api/v1/contracts/:id/transitions", () => {
        later += 1;
        return ok(contract({ version: 4, state: "AGREED" }));
      }),
    );
    renderDraft("/contracts/new?draft=B010-2026-0001&step=2");
    await sendToSign(userEvent.setup());
    expect(await screen.findByTestId("draft-error")).toHaveTextContent(
      "người khác sửa",
    );
    // Neither the signers nor the send follow a refused save.
    expect(later).toBe(0);
    expect(screen.queryByTestId("positions-page")).not.toBeInTheDocument();
    expect(screen.getByTestId("members-submit")).toBeInTheDocument();
  });

  it("saves what changed before going on to the review", async () => {
    serveTemplates();
    serveContract(contract());
    let saved = false;
    server.use(
      http.put("*/api/v1/contracts/:id/members", () => {
        saved = true;
        return ok(contract({ version: 3 }));
      }),
      http.patch("*/api/v1/contracts/:id", () => ok(contract({ version: 4 }))),
    );
    renderDraft("/contracts/new?draft=B010-2026-0001&step=2");
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("member-add"));
    await user.click(screen.getByTestId("draft-to-review"));
    expect(await screen.findByTestId("review-page")).toBeInTheDocument();
    expect(saved).toBe(true);
  });

  it("clears the previous member validation error after a successful retry", async () => {
    serveTemplates();
    serveContract(contract());
    let attempts = 0;
    server.use(
      http.put("*/api/v1/contracts/:id/members", () => {
        attempts += 1;
        return attempts === 1
          ? fail(422, "INVALID_MEMBERS")
          : ok(contract({ version: 3 }));
      }),
      http.patch("*/api/v1/contracts/:id", () => ok(contract({ version: 4 }))),
      http.post("*/api/v1/contracts/:id/transitions", () =>
        ok(contract({ version: 4, state: "AGREED" })),
      ),
    );
    renderDraft("/contracts/new?draft=B010-2026-0001&step=2");
    const user = userEvent.setup();
    await sendToSign(user);
    expect(await screen.findByTestId("draft-error")).toBeInTheDocument();
    await sendToSign(user);
    await waitFor(() =>
      expect(screen.queryByTestId("draft-error")).not.toBeInTheDocument(),
    );
    expect(attempts).toBe(2);
  });

  it("explains a version conflict instead of overwriting", async () => {
    serveTemplates();
    serveContract(contract());
    server.use(
      http.put("*/api/v1/contracts/:id/milestones", () =>
        fail(409, "VERSION_CONFLICT"),
      ),
    );
    renderDraft("/contracts/new?draft=B010-2026-0001&step=1");
    await userEvent
      .setup()
      .click(await screen.findByTestId("milestones-submit"));
    expect(await screen.findByTestId("draft-error")).toHaveTextContent(
      "người khác sửa",
    );
  });

  it("a contract past drafting cannot be edited here", async () => {
    serveTemplates();
    serveContract(contract({ state: "AGREED" }));
    renderDraft("/contracts/new?draft=B010-2026-0001");
    expect(
      await screen.findByText(/không sửa điều khoản được nữa/),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("milestones-submit")).not.toBeInTheDocument();
  });

  it("a user without drafting rights gets the forbidden page", () => {
    renderDraft("/contracts/new", ["contracts:read"]);
    expect(screen.getByTestId("forbidden")).toBeInTheDocument();
  });
});

describe("the contract's documents", () => {
  const pdf = (name = "hop-dong.pdf", size = 1024) =>
    new File([new Uint8Array(size)], name, { type: "application/pdf" });

  it("refuses a file that is not PDF or DOCX, and lists appendices it may remove", async () => {
    serveTemplates();
    serveContract(contract());
    renderDraft("/contracts/new?draft=B010-2026-0001&step=0");
    const user = userEvent.setup({ applyAccept: false });
    const section = await screen.findByTestId("contract-document-section");
    await user.upload(
      screen.getByTestId("contract-file-input"),
      new File(["x"], "bang.xlsx"),
    );
    expect(
      within(section).getByText("Chỉ chấp nhận tệp PDF hoặc DOCX."),
    ).toBeInTheDocument();
    await user.upload(screen.getByTestId("contract-file-input"), pdf());
    expect(within(section).getByText("hop-dong.pdf")).toBeInTheDocument();
    const appendix = section.querySelector(
      'input[type="file"][multiple]',
    ) as HTMLInputElement;
    await user.upload(appendix, pdf("phu-luc-1.pdf"));
    const tag = within(section).getByText("phu-luc-1.pdf");
    await user.click(
      tag.closest(".ant-tag")!.querySelector(".ant-tag-close-icon")!,
    );
    expect(within(section).queryByText("phu-luc-1.pdf")).toBeNull();
    expect(screen.getByTestId("generate-contract-sample")).toBeDisabled();
  });

  it("cuts the new draft from the milestone template picked for its type", async () => {
    const stage = {
      sequence: 1,
      type: "SIGNING",
      name: "Ký",
      paymentPercent: "100.00",
      eventTypes: ["CONTRACT_SIGNED"],
      latePenalty: false,
      offsetDays: 5,
    };
    const flow = (id: string, name: string, contractType: string) => ({
      id,
      version: 1,
      name,
      description: "",
      contractType,
      ruleSetId: "R",
      ruleSetVersion: "1.0.0",
      active: true,
      origin: "SEED",
      stages: [stage],
    });
    server.use(
      http.get("*/api/v1/templates", () =>
        ok({
          contractTemplates: [template],
          workflows: [
            flow("WF_GOODS_2STAGE", "Giao một lần", "GOODS_SUPPLY"),
            flow("WF_SERVICE_3STAGE", "Dịch vụ ba giai đoạn", "SERVICES"),
          ],
        }),
      ),
    );
    let body: Record<string, unknown> = {};
    server.use(
      http.post("*/api/v1/contracts", async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>;
        serveContract(contract());
        return ok(contract(), { status: 201 });
      }),
    );
    renderDraft();
    const user = userEvent.setup();
    await enter(user, await screen.findByTestId("terms-title"), "Máy chủ");
    await enter(user, screen.getByTestId("terms-supplier"), "S015");
    const picker = screen.getByTestId("terms-workflow");
    await user.click(within(picker).getByRole("combobox"));
    // Only the templates of the type picked are offered.
    expect(screen.queryByTitle("Dịch vụ ba giai đoạn (1 mốc)")).toBeNull();
    await user.click(await screen.findByTitle("Giao một lần (1 mốc)"));
    await user.click(saveTerms());
    await waitFor(() => expect(body.workflowId).toBe("WF_GOODS_2STAGE"));
  });

  it("a template that names its milestone schedule starts the draft from it", async () => {
    server.use(
      http.get("*/api/v1/templates", () =>
        ok({
          contractTemplates: [{ ...template, workflowId: "WF_GOODS_2STAGE" }],
          workflows: [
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
                  paymentPercent: "100.00",
                  eventTypes: ["CONTRACT_SIGNED"],
                  latePenalty: false,
                  offsetDays: 5,
                },
              ],
            },
          ],
        }),
      ),
    );
    let body: Record<string, unknown> = {};
    server.use(
      http.post("*/api/v1/contracts", async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>;
        serveContract(contract());
        return ok(contract(), { status: 201 });
      }),
    );
    renderDraft();
    const user = userEvent.setup();
    await enter(user, await screen.findByTestId("terms-title"), "Máy in");
    await enter(user, screen.getByTestId("terms-supplier"), "S015");
    // Already chosen: the drafter picks the template only.
    expect(screen.getByTestId("terms-workflow")).toHaveTextContent(
      "Giao một lần",
    );
    // Said where it came from, with its instalments.
    expect(screen.getByTestId("terms-workflow-note")).toHaveTextContent(
      'Theo mẫu "Bên mua ký trước" · Ký hợp đồng 100%',
    );
    await user.click(saveTerms());
    await waitFor(() => expect(body.workflowId).toBe("WF_GOODS_2STAGE"));
  });

  it("takes the terms read from the contract file and says step 2 offers its milestones", async () => {
    serveTemplates();
    server.use(
      http.post("*/api/v1/contracts/milestone-suggestions", () =>
        ok({
          terms: {
            title: "Cung cấp máy phát điện",
            valueVnd: "750000000",
            valueQuote: "Giá trị hợp đồng là 750.000.000 đồng.",
            startDate: null,
            endDate: null,
            periodQuote: null,
            contractType: "GOODS_SUPPLY",
            contractTypeQuote: null,
            graceDays: 3,
            penaltyRatePct: "0.05",
            maxPenaltyPct: "5.00",
            penaltyQuote: null,
            problems: ["PERIOD_MISSING", "PENALTY_QUOTE_NOT_FOUND"],
          },
          milestones: [{}, {}],
          totalPercent: "100",
          problems: [],
          model: "gpt-4o-mini",
        }),
      ),
    );
    renderDraft();
    const user = userEvent.setup();
    await screen.findByTestId("terms-title");
    await user.upload(
      screen.getByTestId("contract-read-file"),
      new File(["%PDF"], "hop-dong.pdf", { type: "application/pdf" }),
    );
    await user.click(await screen.findByTestId("contract-read-apply"));
    expect(screen.getByTestId("terms-title")).toHaveValue(
      "Cung cấp máy phát điện",
    );
    expect(screen.getByTestId("terms-workflow-note")).toHaveTextContent(
      "Bước 2 sẽ lấy 2 đợt thanh toán đọc từ file hợp đồng",
    );
  });

  it("a saved draft switches its template", async () => {
    const other: ContractTemplate = {
      ...template,
      id: "SUPPLIER_FIRST",
      version: 2,
      name: "Nhà cung cấp ký trước",
      signerRoles: "SUPPLIER;CONTRACT_OWNER",
    };
    server.use(
      http.get("*/api/v1/templates", () =>
        ok({ contractTemplates: [template, other], workflows: [] }),
      ),
    );
    serveContract(
      contract({ signers: [{ party: "BUYER", userId: "u-owner" }] }),
    );
    const patches: Record<string, unknown>[] = [];
    server.use(
      http.patch("*/api/v1/contracts/:id", async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>;
        patches.push(body);
        return ok(
          contract({
            version: 3,
            templateId: "SUPPLIER_FIRST",
            signers: [],
          }),
        );
      }),
    );
    renderDraft("/contracts/new?draft=B010-2026-0001&step=0");
    const user = userEvent.setup();
    const picker = await screen.findByTestId("terms-template");
    await user.click(within(picker).getByRole("combobox"));
    await user.click(await screen.findByTitle("Nhà cung cấp ký trước"));
    await user.click(saveTerms());
    await waitFor(() => expect(patches).toHaveLength(1));
    expect(patches[0]).toMatchObject({
      templateId: "SUPPLIER_FIRST",
      templateVersion: 2,
    });
    expect(
      await screen.findByText(/chọn lại người ký ở bước 3/),
    ).toBeInTheDocument();
  });

  it("saving the terms uploads the file to signing, then keeps its reference on the draft", async () => {
    serveTemplates();
    serveContract(contract());
    // jsdom's FormData does not reach the mock server through fetch, so the upload call itself
    // is recorded (the real browser sends it to signing's POST /documents).
    upload.mockClear();
    const patches: Record<string, unknown>[] = [];
    server.use(
      http.patch("*/api/v1/contracts/:id", async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>;
        patches.push(body);
        return ok(
          contract({
            version: Number(body.version) + 1,
            documentBody: String(body.documentBody ?? ""),
            ...(body.document
              ? { document: body.document as Contract["document"] }
              : {}),
          }),
        );
      }),
    );
    renderDraft("/contracts/new?draft=B010-2026-0001&step=0");
    const user = userEvent.setup();
    await user.type(
      await screen.findByTestId("contract-document-body"),
      "Bảo hành tại chỗ.",
    );
    await user.upload(screen.getByTestId("contract-file-input"), pdf());
    await user.click(saveTerms());
    await waitFor(() => expect(patches).toHaveLength(2));
    expect(patches[0]).toMatchObject({
      version: 2,
      documentBody: "Bảo hành tại chỗ.",
    });
    expect(
      upload.mock.calls.map(([id, file, purpose]) => [id, file.name, purpose]),
    ).toEqual([["B010-2026-0001", "hop-dong.pdf", "PRIMARY"]]);
    expect(patches[1]).toMatchObject({
      version: 3,
      document: { id: "doc-1", name: "hop-dong.pdf", kind: "PDF" },
      appendices: [],
    });
  });

  it("keeps the saved draft when the file upload after it fails: the next save edits it, not a stale version", async () => {
    serveTemplates();
    serveContract(contract());
    upload.mockClear();
    upload.mockRejectedValueOnce(new ApiError(413, "FILE_TOO_LARGE", ""));
    const versions: number[] = [];
    server.use(
      http.patch("*/api/v1/contracts/:id", async ({ request }) => {
        const body = (await request.json()) as { version: number };
        versions.push(body.version);
        return ok(contract({ version: body.version + 1 }));
      }),
    );
    renderDraft("/contracts/new?draft=B010-2026-0001&step=0");
    const user = userEvent.setup();
    await user.upload(await screen.findByTestId("contract-file-input"), pdf());
    await user.click(saveTerms());
    // The terms went through; the upload's error is shown and the terms step stays open.
    expect(await screen.findByTestId("draft-error")).toBeInTheDocument();
    expect(saveTerms()).toBeInTheDocument();
    // Saving again sends the version the service answered (3), not the one read first (2).
    await user.click(saveTerms());
    await waitFor(() => expect(versions).toEqual([2, 3, 4]));
  });
});

describe("milestone penalty clarity", () => {
  it("shows shared penalty terms and opens their editor", async () => {
    serveTemplates();
    serveContract(contract());
    renderDraft("/contracts/new?draft=B010-2026-0001&step=1");
    const summary = await screen.findByTestId("milestone-penalty-summary");
    expect(summary).toHaveTextContent("Ân hạn: 5 ngày");
    expect(summary).toHaveTextContent("0,10% / ngày");
    expect(summary).toHaveTextContent("Mức trần: 8,00%");
    await userEvent.setup().click(screen.getByTestId("edit-milestone-penalty"));
    expect(await screen.findByTestId("terms-max-penalty")).toBeVisible();
  });
  it("keeps unsaved milestones when the drafter cancels leaving for penalty terms", async () => {
    serveTemplates();
    serveContract(contract());
    renderDraft("/contracts/new?draft=B010-2026-0001&step=1");
    const user = userEvent.setup();
    const share = await screen.findByLabelText("Tỷ lệ (%) 1");
    await user.clear(share);
    await enter(user, share, "30");
    await user.click(screen.getByTestId("edit-milestone-penalty"));
    await user.click(
      await screen.findByRole("button", { name: "Ở lại chỉnh mốc" }),
    );
    expect(screen.getByLabelText("Tỷ lệ (%) 1")).toHaveValue("30");
  });
  it("changing only penalty terms does not send schedule fields that would replace edited milestones", async () => {
    let body: Record<string, unknown> = {};
    serveTemplates();
    serveContract(contract());
    server.use(
      http.patch("*/api/v1/contracts/:id", async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>;
        return ok(contract({ version: 3, maxPenaltyPct: "7.00" }));
      }),
    );
    renderDraft("/contracts/new?draft=B010-2026-0001&step=0");
    const user = userEvent.setup();
    const cap = await screen.findByTestId("terms-max-penalty");
    await user.clear(cap);
    await enter(user, cap, "7.00");
    await user.click(saveTerms());
    await waitFor(() => expect(body.maxPenaltyPct).toBe("7.00"));
    for (const key of ["type", "valueVnd", "startDate", "endDate"])
      expect(body).not.toHaveProperty(key);
  });
});

it("opens optional evidence instructions on demand and saves them with the milestone", async () => {
  let body: { milestones?: { evidenceNote?: string }[] } = {};
  serveTemplates();
  serveContract(contract());
  server.use(
    http.put("*/api/v1/contracts/:id/milestones", async ({ request }) => {
      body = (await request.json()) as typeof body;
      return ok(contract({ version: 3 }));
    }),
  );
  renderDraft("/contracts/new?draft=B010-2026-0001&step=1");
  const user = userEvent.setup();
  await user.click(
    await screen.findByRole("button", { name: "Yêu cầu chứng từ 1" }),
  );
  await user.type(
    screen.getByRole("textbox", { name: "Yêu cầu chứng từ 1" }),
    "Giữ tệp gốc và bản có chữ ký.",
  );
  await user.click(screen.getByTestId("milestones-submit"));
  await screen.findByTestId("members-submit");
  expect(body.milestones?.[0].evidenceNote).toBe(
    "Giữ tệp gốc và bản có chữ ký.",
  );
});

it("keeps the contract preview beside the members and signing controls", async () => {
  serveTemplates();
  serveContract(contract());
  renderDraft("/contracts/new?draft=B010-2026-0001&step=2");
  expect(await screen.findByTestId("members-split")).toBeVisible();
  expect(screen.getByTestId("members-contract-preview")).toBeVisible();
  expect(screen.getByTestId("members-submit")).toBeVisible();
  expect(screen.getByTestId("signer-list")).toBeVisible();
});

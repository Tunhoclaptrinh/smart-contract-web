import { describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "antd";
import { HttpResponse } from "msw";
import { Route, Routes } from "react-router-dom";
import { renderWithApp, testUser } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";
import type { Contract, ContractTemplate } from "../types";
import ContractDraftPage from "./ContractDraftPage";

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

/** The save button of step 1: the last of CodeCash's form footer (cancel, then save). */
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

  it("the sample button fills the empty fields only, and the preview follows", async () => {
    serveTemplates();
    renderDraft();
    const user = userEvent.setup();
    await enter(user, await screen.findByTestId("terms-title"), "Tên của tôi");
    await user.click(screen.getByTestId("demo-fill"));
    // A typed title is kept; the empty value is filled and shown on the paper.
    expect(screen.getByTestId("terms-title")).toHaveValue("Tên của tôi");
    expect(screen.getByTestId("contract-preview")).toHaveTextContent(
      "1.000.000.000 đồng",
    );
    expect(screen.getByTestId("contract-preview")).toHaveTextContent(
      "Tên của tôi",
    );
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
    await enter(user, value, "1250500000");
    expect(value).toHaveValue("1.250.500.000");
    await enter(user, screen.getByTestId("terms-title"), "X");
    await enter(user, screen.getByTestId("terms-supplier"), "S015");
    await user.click(saveTerms());
    await waitFor(() => expect(body.valueVnd).toBe("1250500000"));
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
    await user.click(screen.getByTestId("milestones-submit"));
    await screen.findByTestId("members-submit");
    expect(body.version).toBe(2);
    expect(body.milestones?.[0].paymentPercent).toBe("30");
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

  it("saves the members, then the signers on the new version", async () => {
    serveTemplates();
    serveContract(contract());
    const calls: { method: string; version: number }[] = [];
    server.use(
      http.put("*/api/v1/contracts/:id/members", async ({ request }) => {
        const body = (await request.json()) as { version: number };
        calls.push({ method: "PUT", version: body.version });
        return ok(contract({ version: 3 }));
      }),
      http.patch("*/api/v1/contracts/:id", async ({ request }) => {
        const body = (await request.json()) as { version: number };
        calls.push({ method: "PATCH", version: body.version });
        return ok(contract({ version: 4 }));
      }),
    );
    renderDraft("/contracts/new?draft=B010-2026-0001&step=2");
    await userEvent.setup().click(await screen.findByTestId("members-submit"));
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(calls).toEqual([
      { method: "PUT", version: 2 },
      { method: "PATCH", version: 3 },
    ]);
    // The last step is done: the contract opens, ready to be sent for review.
    expect(await screen.findByTestId("review-page")).toBeInTheDocument();
  });

  it("stays on the step when the service refuses the members", async () => {
    serveTemplates();
    serveContract(contract());
    server.use(
      http.put("*/api/v1/contracts/:id/members", () =>
        fail(409, "VERSION_CONFLICT"),
      ),
    );
    renderDraft("/contracts/new?draft=B010-2026-0001&step=2");
    await userEvent.setup().click(await screen.findByTestId("members-submit"));
    expect(await screen.findByTestId("draft-error")).toBeInTheDocument();
    expect(screen.queryByTestId("review-page")).not.toBeInTheDocument();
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
    );
    renderDraft("/contracts/new?draft=B010-2026-0001&step=2");
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("members-submit"));
    expect(await screen.findByTestId("draft-error")).toBeInTheDocument();
    await user.click(screen.getByTestId("members-submit"));
    await waitFor(() =>
      expect(screen.queryByTestId("draft-error")).not.toBeInTheDocument(),
    );
    expect(attempts).toBe(2);
  });

  it("the last step leads to the review, where the draft is sent", async () => {
    serveTemplates();
    serveContract(contract());
    renderDraft("/contracts/new?draft=B010-2026-0001&step=2");
    await userEvent.setup().click(await screen.findByTestId("draft-to-review"));
    expect(await screen.findByTestId("review-page")).toBeInTheDocument();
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

describe("the contract's documents (CodeCash UploadDocumentSection)", () => {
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

  it("a saved draft switches its template, as CodeCash let the drafter", async () => {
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
});

import { beforeEach, describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "antd";
import { HttpResponse } from "msw";
import { Route, Routes } from "react-router-dom";
import { renderWithApp, testUser } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";
import type { Contract, ContractComment } from "../types";
import ContractReviewPage from "./ContractReviewPage";

const READ = ["contracts:read"];
const NOT_FOUND = /Không tìm thấy hợp đồng/;
const DRAFTER = [...READ, "contracts:draft-write"];
const buyer = testUser({ permissions: DRAFTER });
const buyerWithSlots = testUser({
  permissions: [...DRAFTER, "contracts:signature-slots"],
});
/** A party's confirmation of version 3, from the old review round (BR-A08). */
const confirmation = (party: "BUYER" | "SUPPLIER") => ({
  party,
  organizationId: party === "BUYER" ? "B010" : "S015",
  userId: party === "BUYER" ? "u-owner" : "u-supplier",
  contractVersion: 3,
  confirmedAt: "2026-11-30T08:00:00.000Z",
});
const supplier = testUser({
  id: "u-supplier",
  role: "SUPPLIER",
  organizationId: "S015",
  partyId: "S015",
  permissions: READ,
});

const contract = (overrides: Partial<Contract> = {}): Contract => ({
  id: "B010-2026-0001",
  code: "B010-2026-0001",
  title: "Cung cấp máy chủ",
  state: "IN_REVIEW",
  type: "GOODS_SUPPLY",
  organizationId: "B010",
  supplierId: "S015",
  valueVnd: "1250500000",
  startDate: "2026-12-01",
  endDate: "2027-06-30",
  version: 3,
  updatedAt: "2026-11-30T10:00:00.000Z",
  templateId: "BUYER_FIRST",
  templateVersion: 1,
  workflowTemplate: "WF_GOODS_4STAGE",
  reviewerId: null,
  approvalPolicy: "SINGLE_BUYER_APPROVAL",
  legalProfile: "COMMERCIAL",
  graceDays: 5,
  penaltyRatePct: "0.10",
  maxPenaltyPct: "8.00",
  paymentTermDays: 30,
  latePaymentRatePct: "10.00",
  signers: [
    { party: "BUYER", userId: "u-owner" },
    { party: "SUPPLIER", userId: "u-supplier" },
  ],
  milestones: [
    {
      sequence: 1,
      type: "SIGNING",
      name: "Ký hợp đồng",
      paymentPercent: "100.00",
      plannedVnd: "1250500000",
      dueDate: "2026-12-12",
      eventTypes: ["CONTRACT_SIGNED"],
      latePenalty: false,
      approval: "CONTRACT",
      source: "WORKFLOW",
    },
  ],
  members: [
    {
      userId: "u-owner",
      party: "BUYER",
      role: "CONTRACT_OWNER",
      duties: [{ sequence: 1, duty: "EXECUTOR" }],
    },
    { userId: "u-supplier", party: "SUPPLIER", duties: [] },
  ],
  confirmations: [],
  changeRequest: null,
  cancelReason: null,
  activatedAt: null,
  createdAt: "2026-11-29T10:00:00.000Z",
  ...overrides,
});

const comment = (text: string, userId = "u-supplier"): ContractComment => ({
  id: text,
  contractId: "B010-2026-0001",
  userId,
  party: userId === "u-owner" ? "BUYER" : "SUPPLIER",
  text,
  createdAt: "2026-11-30T09:00:00.000Z",
});

function serve(data: Contract, comments: ContractComment[] = []) {
  server.use(
    http.get("*/api/v1/contracts/:id", () => ok(data)),
    http.get("*/api/v1/contracts/:id/comments", () => ok(comments)),
  );
}

/** The bodies sent to the transitions endpoint, answered with `answer`. */
function serveTransitions(answer: (body: Record<string, unknown>) => Response) {
  const sent: Record<string, unknown>[] = [];
  server.use(
    http.post("*/api/v1/contracts/:id/transitions", async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>;
      sent.push(body);
      return answer(body);
    }),
  );
  return sent;
}

function renderReview(user = buyer, query = "") {
  return renderWithApp(
    <App>
      <Routes>
        <Route path="/contracts/:id" element={<ContractReviewPage />} />
        <Route
          path="/contracts/:id/sign-positions"
          element={<div data-testid="positions-page" />}
        />
        <Route
          path="/contracts/new"
          element={<div data-testid="draft-page" />}
        />
      </Routes>
    </App>,
    { path: `/contracts/B010-2026-0001${query}`, user },
  );
}

describe("the steps of each party (BR-A02)", () => {
  it("the buyer drafter sends a ready draft straight to signing", async () => {
    serve(contract({ state: "DRAFT", version: 2 }));
    const sent = serveTransitions(() =>
      ok(contract({ state: "AGREED", version: 2 })),
    );
    renderReview(buyerWithSlots);
    const user = userEvent.setup();
    const send = await screen.findByTestId("review-SEND_TO_SIGN");
    // A draft sent straight to signing has no review thread.
    expect(screen.queryByTestId("comment-dock")).not.toBeInTheDocument();
    await user.click(send);
    await user.click(await screen.findByRole("button", { name: "Đồng ý" }));
    await waitFor(() =>
      expect(sent).toEqual([{ action: "SEND_TO_SIGN", version: 2 }]),
    );
    // It goes on to the signature positions.
    expect(await screen.findByTestId("positions-page")).toBeInTheDocument();
  });

  it("the buyer reopens an agreed contract to edit it", async () => {
    serve(contract({ state: "AGREED", version: 2 }));
    const sent = serveTransitions(() =>
      ok(contract({ state: "DRAFT", version: 2 })),
    );
    renderReview();
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("review-REOPEN"));
    await user.click(await screen.findByRole("button", { name: "Đồng ý" }));
    await waitFor(() =>
      expect(sent).toEqual([{ action: "REOPEN", version: 2 }]),
    );
    expect(await screen.findByTestId("draft-page")).toBeInTheDocument();
  });

  it("lists what blocks signing, so the drafter knows what to fix", async () => {
    serve(contract({ state: "DRAFT" }));
    serveTransitions(() =>
      HttpResponse.json(
        {
          status: 422,
          code: "EXECUTOR_MISSING",
          errors: [
            { field: "milestones.0", code: "EXECUTOR_MISSING" },
            { field: "signers.1.userId", code: "INVALID_SIGNER" },
          ],
        },
        { status: 422 },
      ),
    );
    renderReview();
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("review-SEND_TO_SIGN"));
    await user.click(await screen.findByRole("button", { name: "Đồng ý" }));
    const error = await screen.findByTestId("review-error");
    expect(error).toHaveTextContent("Chưa chuyển sang ký được");
    expect(within(error).getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByTestId("review-edit")).toBeInTheDocument();
  });

  it("the supplier must say what to change", async () => {
    serve(contract());
    const sent = serveTransitions(() =>
      ok(
        contract({
          state: "CHANGES_REQUESTED",
          changeRequest: {
            userId: "u-supplier",
            reason: "Lùi hạn giao hàng",
            requestedAt: "2026-11-30T10:00:00.000Z",
          },
        }),
      ),
    );
    renderReview(supplier);
    const user = userEvent.setup();
    const requestChanges = await screen.findByTestId("review-REQUEST_CHANGES");
    // The buyer's steps are not the supplier's to take.
    for (const action of ["SEND_TO_SIGN", "REOPEN", "CANCEL"])
      expect(screen.queryByTestId(`review-${action}`)).not.toBeInTheDocument();
    await user.click(requestChanges);
    await user.click(await screen.findByTestId("reason-submit"));
    expect(
      await screen.findByText("Hãy ghi rõ cần sửa gì để bên mua biết."),
    ).toBeInTheDocument();
    expect(sent).toHaveLength(0);

    await user.type(screen.getByTestId("reason-text"), "Lùi hạn giao hàng");
    await user.click(screen.getByTestId("reason-submit"));
    await waitFor(() =>
      expect(sent).toEqual([
        { action: "REQUEST_CHANGES", version: 3, reason: "Lùi hạn giao hàng" },
      ]),
    );
    expect(await screen.findByTestId("change-request")).toHaveTextContent(
      "Lùi hạn giao hàng",
    );
  });

  it("a refused change request keeps what the supplier wrote", async () => {
    serve(contract());
    serveTransitions(() => fail(409, "VERSION_CONFLICT"));
    renderReview(supplier);
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("review-REQUEST_CHANGES"));
    await user.type(screen.getByTestId("reason-text"), "Lùi hạn giao hàng");
    await user.click(screen.getByTestId("reason-submit"));
    expect(await screen.findByTestId("review-error")).toHaveTextContent(
      "người khác sửa",
    );
    expect(screen.getByTestId("reason-text")).toHaveValue("Lùi hạn giao hàng");
  });

  it("a reader of neither party sees the contract but takes no step", async () => {
    serve(contract());
    renderReview(
      testUser({ organizationId: "OPS", role: "AUDITOR", permissions: READ }),
      "?tab=comments",
    );
    expect(
      await screen.findByRole("heading", { name: /Cung cấp máy chủ/ }),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("review-CONFIRM")).not.toBeInTheDocument();
    expect(screen.queryByTestId("comment-text")).not.toBeInTheDocument();
    expect(screen.queryByText(/Trao đổi đã đóng/)).not.toBeInTheDocument();
  });
});

describe("confirming the terms (BR-A08)", () => {
  it("asks the party that has not confirmed this version yet", async () => {
    serve(
      contract({
        confirmations: [
          {
            party: "SUPPLIER",
            organizationId: "S015",
            userId: "u-supplier",
            contractVersion: 3,
            confirmedAt: "2026-11-30T09:00:00.000Z",
          },
        ],
      }),
    );
    renderReview();
    expect(await screen.findByTestId("review-CONFIRM")).toBeInTheDocument();
  });

  it("terms changed meanwhile: the screen reloads and explains", async () => {
    let reads = 0;
    server.use(
      http.get("*/api/v1/contracts/:id", () => {
        reads += 1;
        return ok(contract({ version: reads > 1 ? 4 : 3 }));
      }),
      http.get("*/api/v1/contracts/:id/comments", () => ok([])),
    );
    serveTransitions(() => fail(409, "CONFIRMATION_RESET"));
    renderReview();
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("review-CONFIRM"));
    await user.click(await screen.findByRole("button", { name: "Đồng ý" }));
    expect(await screen.findByTestId("review-error")).toHaveTextContent(
      "Điều khoản vừa đổi sang bản mới",
    );
    await waitFor(() => expect(reads).toBe(2));
  });
});

describe("the review thread", () => {
  it("a member reads the thread and adds to it", async () => {
    let comments = [comment("Bên bán đồng ý tiến độ")];
    serve(contract());
    server.use(
      http.get("*/api/v1/contracts/:id/comments", () => ok(comments)),
      http.post("*/api/v1/contracts/:id/comments", async ({ request }) => {
        const { text } = (await request.json()) as { text: string };
        const added = comment(text, "u-owner");
        comments = [...comments, added];
        return ok(added, { status: 201 });
      }),
    );
    renderReview(buyer, "?tab=comments");
    expect(
      await screen.findByText("Bên bán đồng ý tiến độ"),
    ).toBeInTheDocument();
    const user = userEvent.setup();
    expect(screen.getByTestId("comment-send")).toBeDisabled();
    await user.type(screen.getByTestId("comment-text"), "Bên mua cũng đồng ý");
    await user.click(screen.getByTestId("comment-send"));
    expect(await screen.findByText("Bên mua cũng đồng ý")).toBeInTheDocument();
    expect(screen.getAllByTestId("comment")).toHaveLength(2);
    expect(screen.getByText("Bạn")).toBeInTheDocument();
  });

  it("opens from the round button in the corner, on any tab", async () => {
    serve(contract(), [comment("Bên bán hỏi về MS2")]);
    renderReview(buyer);
    const user = userEvent.setup();
    const dock = await screen.findByTestId("comment-dock");
    expect(screen.queryByTestId("comment-window")).not.toBeInTheDocument();
    await waitFor(() =>
      expect(dock.closest(".ant-badge")).toHaveTextContent("1"),
    );
    await user.click(dock);
    expect(await screen.findByText("Bên bán hỏi về MS2")).toBeInTheDocument();
    expect(
      screen.queryByRole("tab", { name: /Trao đổi/ }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByTestId("comment-close"));
    expect(screen.queryByTestId("comment-window")).not.toBeInTheDocument();
  });

  it("Enter sends, Shift+Enter starts a new line", async () => {
    const sent: string[] = [];
    serve(contract());
    server.use(
      http.post("*/api/v1/contracts/:id/comments", async ({ request }) => {
        const { text } = (await request.json()) as { text: string };
        sent.push(text);
        return ok(comment(text, "u-owner"), { status: 201 });
      }),
    );
    renderReview(buyer, "?tab=comments");
    const user = userEvent.setup();
    const box = await screen.findByTestId("comment-text");
    await user.type(box, "Dòng một{Shift>}{Enter}{/Shift}dòng hai{Enter}");
    await waitFor(() => expect(sent).toEqual(["Dòng một\ndòng hai"]));
  });

  it("a thread closed meanwhile reloads the contract", async () => {
    let reads = 0;
    server.use(
      http.get("*/api/v1/contracts/:id", () => {
        reads += 1;
        return ok(
          contract(
            reads > 1
              ? { state: "AGREED", confirmations: [confirmation("BUYER")] }
              : { state: "IN_REVIEW" },
          ),
        );
      }),
      http.get("*/api/v1/contracts/:id/comments", () => ok([])),
      http.post("*/api/v1/contracts/:id/comments", () =>
        fail(409, "CONTRACT_LOCKED"),
      ),
    );
    renderReview(buyer, "?tab=comments");
    const user = userEvent.setup();
    await user.type(await screen.findByTestId("comment-text"), "Còn kịp không");
    await user.click(screen.getByTestId("comment-send"));
    expect(await screen.findByText(/Trao đổi đã đóng/)).toBeInTheDocument();
    expect(screen.queryByTestId("review-CONFIRM")).not.toBeInTheDocument();
  });

  it("closes once the parties agreed", async () => {
    serve(
      contract({
        state: "AGREED",
        confirmations: [confirmation("BUYER"), confirmation("SUPPLIER")],
      }),
      [comment("Đã chốt")],
    );
    renderReview(buyer, "?tab=comments");
    expect(await screen.findByText("Đã chốt")).toBeInTheDocument();
    expect(screen.queryByTestId("comment-text")).not.toBeInTheDocument();
    expect(screen.getByText(/Trao đổi đã đóng/)).toBeInTheDocument();
  });
});

describe("access", () => {
  it("a contract the caller may not see is not found (BR-A01)", async () => {
    server.use(
      http.get("*/api/v1/contracts/:id", () => fail(404, "RECORD_NOT_FOUND")),
    );
    renderReview();
    expect(await screen.findByText(NOT_FOUND)).toBeInTheDocument();
  });

  it("a user without contracts:read gets the forbidden page", () => {
    renderReview(testUser({ permissions: [] }));
    expect(screen.getByTestId("forbidden")).toBeInTheDocument();
  });
});

describe("the parties' names", () => {
  it("shows the names stored with the contract, even to a supplier who reads no companies", async () => {
    serve(
      contract({
        buyerName: "Nova An Business JSC",
        supplierName: "Phú Minh Technology JSC",
      }),
    );
    renderReview(supplier);
    const terms = await screen.findByTestId("review-summary");
    expect(terms).toHaveTextContent("Bên muaNova An Business JSC");
    expect(terms).toHaveTextContent("Bên bánPhú Minh Technology JSC");
  });

  it("an older contract without names falls back to the company codes", async () => {
    serve(contract());
    renderReview(supplier);
    const terms = await screen.findByTestId("review-summary");
    expect(terms).toHaveTextContent("Bên muaB010");
    expect(terms).toHaveTextContent("Bên bánS015");
  });
});

describe("laid out as a contract detail", () => {
  function renderAt(path: string, user = buyer) {
    return renderWithApp(
      <App>
        <Routes>
          <Route path="/contracts/:id" element={<ContractReviewPage />} />
          <Route
            path="/execution/contracts/:id"
            element={<div data-testid="execution-page" />}
          />
        </Routes>
      </App>,
      { path, user },
    );
  }

  it("keeps the old tabs in their order; amendments and liquidation wait for the signed contract", async () => {
    serve(contract());
    renderReview();
    await screen.findByTestId("review-summary");
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      "Tài liệu gốc",
      "Các mốc (1)",
      "Hợp đồng thông minh",
      "Hồ sơ & sự kiện (0)",
      "Lịch sử trạng thái",
      "Ký hợp đồng",
      "Người tham gia",
    ]);
    expect(screen.getByRole("tab", { selected: true })).toHaveTextContent(
      "Các mốc (1)",
    );
  });

  it("each milestone says who carries it out and who approves it; payments wait for execution", async () => {
    serve(
      contract({
        members: [
          {
            userId: "u-owner",
            party: "BUYER",
            role: "CONTRACT_OWNER",
            duties: [{ sequence: 1, duty: "APPROVER" }],
          },
          {
            userId: "u-supplier",
            party: "SUPPLIER",
            duties: [{ sequence: 1, duty: "EXECUTOR" }],
          },
        ],
      }),
    );
    renderReview();
    const item = await screen.findByTestId("milestone-item");
    expect(item).toHaveTextContent("Chưa thực hiện");
    expect(item).toHaveTextContent("Người thực hiện: u-supplier");
    expect(item).toHaveTextContent(/Người duyệt: Bạn/);
    const summary = screen.getByTestId("review-summary");
    expect(summary).toHaveTextContent("1.250.500.000");
    expect(summary).toHaveTextContent(
      "Số tiền đủ điều kiện, đang giữ và đã chi có khi hợp đồng có hiệu lực.",
    );
  });

  it("the signing tab names each turn by the template's role, waiting once the parties agreed", async () => {
    serve(
      contract({
        state: "AGREED",
        templateSnapshot: {
          id: "BUYER_FIRST",
          name: "Bên mua ký trước",
          signerRoles: "CONTRACT_OWNER;SUPPLIER",
        },
      }),
    );
    renderAt("/contracts/B010-2026-0001?tab=signing");
    const turns = await screen.findAllByTestId("signing-turn");
    expect(turns[0]).toHaveTextContent("Chủ hợp đồng");
    expect(turns[0]).toHaveTextContent("Chờ ký");
    expect(turns[1]).toHaveTextContent("Nhà cung cấp");
  });

  it("the state history shows the stages and each party's confirmation", async () => {
    serve(
      contract({
        confirmations: [
          {
            party: "SUPPLIER",
            organizationId: "S015",
            userId: "u-supplier",
            contractVersion: 3,
            confirmedAt: "2026-11-30T08:00:00.000Z",
          },
        ],
      }),
    );
    renderReview();
    await userEvent
      .setup()
      .click(await screen.findByRole("tab", { name: "Lịch sử trạng thái" }));
    expect(await screen.findByTestId("lifecycle")).toHaveTextContent("Rà soát");
    const history = screen.getByTestId("history");
    expect(history).toHaveTextContent("Nhà cung cấp xác nhận điều khoản bản 3");
    expect(history).toHaveTextContent("Tạo bản nháp");
  });

  it("the history shows legal's decisions on deviations, with the reason", async () => {
    const decided = (
      decision: "APPROVED" | "REJECTED",
      at: string,
      note: string,
    ) => ({
      decision,
      userId: "u-legal",
      name: "Lê Thu Hà",
      role: "LEGAL_REVIEWER",
      at,
      note,
      terms: [{ field: "paymentTermDays" as const, actual: "10" }],
    });
    serve(
      contract({
        deviationReviews: [
          decided("REJECTED", "2026-11-29T08:00:00.000Z", "Hạn quá ngắn"),
          decided("APPROVED", "2026-11-30T08:00:00.000Z", "Độc quyền"),
        ],
      }),
    );
    renderReview();
    await userEvent
      .setup()
      .click(await screen.findByRole("tab", { name: "Lịch sử trạng thái" }));
    const history = await screen.findByTestId("history");
    expect(history).toHaveTextContent(
      "Cán bộ hợp đồng bên mua từ chối ngoại lệ điều khoản",
    );
    expect(history).toHaveTextContent(
      "Cán bộ hợp đồng bên mua duyệt ngoại lệ điều khoản",
    );
    expect(
      within(history)
        .getAllByTestId("history-note")
        .map((note) => note.textContent),
    ).toEqual(["Lý do: Độc quyền", "Lý do: Hạn quá ngắn"]);
    expect(history).toHaveTextContent("Lê Thu Hà");
  });

  it("an active contract adds amendments and liquidation, and sends the running parts to execution", async () => {
    serve(contract({ state: "ACTIVE", activatedAt: "2026-12-01T00:00:00Z" }));
    renderAt("/contracts/B010-2026-0001?tab=events");
    expect(
      await screen.findByRole("tab", { name: "Phụ lục (0)" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Thanh lý" })).toBeInTheDocument();
    const panel = screen.getByTestId("running-only");
    await userEvent
      .setup()
      .click(within(panel).getByRole("button", { name: /Theo dõi thực hiện/ }));
    expect(await screen.findByTestId("execution-page")).toBeInTheDocument();
  });

  it("folds the tools into the menu once there are two, as the old header did", async () => {
    serve(contract({ state: "DRAFT" }));
    renderWithApp(
      <App>
        <Routes>
          <Route path="/contracts/:id" element={<ContractReviewPage />} />
        </Routes>
      </App>,
      {
        path: "/contracts/B010-2026-0001",
        user: testUser({ permissions: [...DRAFTER, "contracts:digitize"] }),
      },
    );
    const more = await screen.findByTestId("review-actions-more");
    expect(screen.queryByTestId("review-edit")).toBeNull();
    await userEvent.setup().click(more);
    expect(await screen.findByTestId("review-edit")).toBeInTheDocument();
    expect(screen.getByTestId("review-digitize")).toBeInTheDocument();
  });

  it("keeps the rule set with its version among the technical details", async () => {
    serve(contract({ ruleSetId: "R_GOODS_STD", ruleSetVersion: "1.0.0" }));
    renderReview();
    const summary = await screen.findByTestId("review-summary");
    await userEvent
      .setup()
      .click(
        within(summary)
          .getByTestId("technical-details")
          .querySelector(".ant-collapse-header") as HTMLElement,
      );
    expect(await screen.findByTestId("review-rule-set")).toHaveTextContent(
      "Hàng hoá tiêu chuẩn · 1.0.0",
    );
  });
});

describe("the document beside the milestones", () => {
  beforeEach(() =>
    server.use(
      http.get("*/api/v1/templates/contract-types", () =>
        ok({ contractTypes: [] }),
      ),
      http.get("*/api/v1/templates/evidence-types", () =>
        ok({ evidenceTypes: [] }),
      ),
    ),
  );

  it("shows the contract's own file when the draft has one, not the sample text", async () => {
    const read: string[] = [];
    serve(
      contract({
        document: { id: "doc-1", name: "hop-dong.pdf", kind: "PDF", size: 10 },
      }),
    );
    server.use(
      http.get("*/api/v1/documents/:id/content", ({ params }) => {
        read.push(String(params.id));
        return HttpResponse.text("%PDF-1.4", {
          headers: { "content-type": "application/pdf" },
        });
      }),
    );
    renderReview(buyer);
    // On a narrow screen the document opens from its button.
    await userEvent.click(await screen.findByTestId("open-contract-preview"));
    await waitFor(() => expect(read).toContain("doc-1"));
    expect(screen.queryByTestId("contract-preview")).toBeNull();
  });

  it("without a file, shows the sample text with the contract's terms", async () => {
    serve(contract());
    renderReview(buyer);
    await userEvent.click(await screen.findByTestId("open-contract-preview"));
    expect(await screen.findByTestId("contract-preview")).toBeInTheDocument();
  });
});

describe("the original documents tab", () => {
  it("lists the stored contract file and its appendices", async () => {
    serve(
      contract({
        document: { id: "doc-1", name: "hop-dong.pdf", kind: "PDF", size: 10 },
        appendices: [
          { id: "doc-2", name: "phu-luc-1.pdf", kind: "PDF", size: 10 },
        ],
      }),
    );
    server.use(
      http.get("*/api/v1/documents/:id/content", () =>
        HttpResponse.text("%PDF-1.4", {
          headers: { "content-type": "application/pdf" },
        }),
      ),
    );
    renderReview(buyer, "?tab=documents");
    expect(await screen.findByTestId("contract-documents")).toHaveTextContent(
      "hop-dong.pdf",
    );
  });

  it("without a stored file, shows the text of the terms and offers to attach one", async () => {
    serve(contract({ state: "DRAFT" }));
    renderReview(buyer, "?tab=documents");
    expect(
      await screen.findByText(/Hợp đồng chưa có tệp gốc/),
    ).toBeInTheDocument();
    expect(screen.getByTestId("documents-attach")).toBeInTheDocument();
  });
});

import { describe, expect, it } from "vitest";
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

function renderReview(user = buyer) {
  return renderWithApp(
    <App>
      <Routes>
        <Route path="/contracts/:id" element={<ContractReviewPage />} />
      </Routes>
    </App>,
    { path: "/contracts/B010-2026-0001", user },
  );
}

describe("the steps of each party (BR-A02)", () => {
  it("the buyer drafter sends a ready draft for review", async () => {
    serve(contract({ state: "DRAFT", version: 2 }));
    const sent = serveTransitions(() =>
      ok(contract({ state: "IN_REVIEW", version: 2 })),
    );
    renderReview();
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("review-SUBMIT_REVIEW"));
    await user.click(await screen.findByRole("button", { name: "Đồng ý" }));
    await waitFor(() =>
      expect(sent).toEqual([{ action: "SUBMIT_REVIEW", version: 2 }]),
    );
    expect(
      await screen.findByText("Đã gửi bên bán rà soát."),
    ).toBeInTheDocument();
    expect(screen.getByTestId("review-CONFIRM")).toBeInTheDocument();
    expect(
      screen.queryByTestId("review-SUBMIT_REVIEW"),
    ).not.toBeInTheDocument();
  });

  it("lists what blocks sending, so the drafter knows what to fix", async () => {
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
    await user.click(await screen.findByTestId("review-SUBMIT_REVIEW"));
    await user.click(await screen.findByRole("button", { name: "Đồng ý" }));
    const error = await screen.findByTestId("review-error");
    expect(error).toHaveTextContent("Chưa gửi rà soát được");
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
    expect(
      screen.queryByTestId("review-SUBMIT_REVIEW"),
    ).not.toBeInTheDocument();
    await user.click(await screen.findByTestId("review-REQUEST_CHANGES"));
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
  it("shows who confirmed this version and asks only the other party", async () => {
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
    expect(await screen.findByTestId("agreement-SUPPLIER")).toHaveTextContent(
      "Đã xác nhận bản 3",
    );
    expect(screen.getByTestId("agreement-BUYER")).toHaveTextContent(
      "Chưa xác nhận",
    );
    expect(screen.getByTestId("review-CONFIRM")).toBeInTheDocument();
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
    renderReview();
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

  it("a thread closed meanwhile reloads the contract", async () => {
    let reads = 0;
    server.use(
      http.get("*/api/v1/contracts/:id", () => {
        reads += 1;
        return ok(contract({ state: reads > 1 ? "AGREED" : "IN_REVIEW" }));
      }),
      http.get("*/api/v1/contracts/:id/comments", () => ok([])),
      http.post("*/api/v1/contracts/:id/comments", () =>
        fail(409, "CONTRACT_LOCKED"),
      ),
    );
    renderReview();
    const user = userEvent.setup();
    await user.type(await screen.findByTestId("comment-text"), "Còn kịp không");
    await user.click(screen.getByTestId("comment-send"));
    expect(await screen.findByText(/Trao đổi đã đóng/)).toBeInTheDocument();
    expect(screen.queryByTestId("review-CONFIRM")).not.toBeInTheDocument();
  });

  it("closes once the parties agreed", async () => {
    serve(contract({ state: "AGREED" }), [comment("Đã chốt")]);
    renderReview();
    expect(await screen.findByText("Đã chốt")).toBeInTheDocument();
    expect(screen.queryByTestId("comment-text")).not.toBeInTheDocument();
    expect(screen.getByText(/Trao đổi đã đóng/)).toBeInTheDocument();
    expect(screen.getByTestId("agreement")).toHaveTextContent(
      "Hai bên đã thống nhất điều khoản bản 3.",
    );
  });
});

describe("access", () => {
  it("a contract the caller may not see is not found (BR-A01)", async () => {
    server.use(
      http.get("*/api/v1/contracts/:id", () => fail(404, "RECORD_NOT_FOUND")),
    );
    renderReview();
    expect(await screen.findByText(NOT_FOUND)).toBeInTheDocument();
    expect(screen.queryByTestId("agreement")).not.toBeInTheDocument();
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
    expect(
      await screen.findByText(
        "Bên mua Nova An Business JSC · Bên bán Phú Minh Technology JSC",
      ),
    ).toBeInTheDocument();
  });

  it("an older contract without names falls back to the company codes", async () => {
    serve(contract());
    renderReview(supplier);
    expect(
      await screen.findByText("Bên mua B010 · Bên bán S015"),
    ).toBeInTheDocument();
  });
});

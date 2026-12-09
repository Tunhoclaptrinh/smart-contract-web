import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "antd";
import { HttpResponse } from "msw";
import { renderWithApp, testUser } from "@/test/render";
import { http, ok, server } from "@/test/server";
import type { TermWarning } from "../lib/standards";
import type { Contract } from "../types";
import { TermWarnings } from "./TermWarnings";

const review: TermWarning = {
  field: "penaltyRatePct",
  verdict: "REVIEW",
  actual: "0.08",
  op: "MIN",
  standard: "0.10",
  fallback: "0.05",
  note: "Hỏi pháp chế nếu dưới 0,05 %.",
};
const unacceptable: TermWarning = {
  field: "graceDays",
  verdict: "UNACCEPTABLE",
  actual: "12",
  op: "MAX",
  standard: "5",
  fallback: "10",
};
const contract = (more: Partial<Contract> = {}) => ({
  id: "B010-2026-0001",
  version: 3,
  termWarnings: [review, unacceptable],
  deviationRequired: true,
  deviationReview: null,
  ...more,
});

function renderBox(
  value: ReturnType<typeof contract>,
  role = "CONTRACT_OWNER",
  onChanged?: (saved: Contract) => void,
) {
  return renderWithApp(
    <App>
      <TermWarnings contract={value} onChanged={onChanged} />
    </App>,
    {
      path: "/contracts/B010-2026-0001",
      user: testUser({ role: role as never }),
    },
  );
}

describe("term warnings on review", () => {
  it("lists each term that misses the company's standard, with its verdict and guidance", () => {
    renderBox(contract());
    const box = screen.getByTestId("term-warnings");
    expect(box).toHaveTextContent("2 điều khoản lệch chuẩn của công ty");
    const rows = within(box).getAllByTestId("term-warning");
    expect(rows[0]).toHaveTextContent(
      "Phạt chậm mỗi ngày: hợp đồng ghi 0,08 %, chuẩn từ 0,10 %. Chấp nhận được từ 0,05 %.",
    );
    expect(rows[0]).toHaveTextContent("Hỏi pháp chế nếu dưới 0,05 %.");
    expect(rows[1]).toHaveTextContent("Không chấp nhận");
    expect(rows[1]).toHaveTextContent("hợp đồng ghi 12 ngày, chuẩn đến 5 ngày");
  });

  it("says a legal reviewer must approve; the drafter has no approve button", () => {
    renderBox(contract());
    expect(screen.getByTestId("deviation-status")).toHaveTextContent(
      "Cần pháp chế hoặc kiểm soát viên duyệt ngoại lệ trước khi chuyển sang ký.",
    );
    expect(screen.queryByTestId("deviation-approve")).toBeNull();
  });

  it("lets a legal reviewer approve with a note, at the version read", async () => {
    let body: Record<string, unknown> = {};
    let saved: Contract | undefined;
    server.use(
      http.post(
        "*/api/v1/contracts/:id/deviation-review",
        async ({ request }) => {
          body = (await request.json()) as Record<string, unknown>;
          return ok({ ...contract(), version: 4 });
        },
      ),
    );
    renderBox(contract(), "LEGAL_REVIEWER", (value) => (saved = value));
    const user = userEvent.setup();
    await user.click(screen.getByTestId("deviation-approve"));
    await user.type(
      await screen.findByTestId("deviation-note"),
      "Nhà cung cấp độc quyền",
    );
    await user.click(screen.getByRole("button", { name: "Duyệt ngoại lệ" }));
    await waitFor(() =>
      expect(body).toEqual({
        version: 3,
        decision: "APPROVE",
        note: "Nhà cung cấp độc quyền",
      }),
    );
    await waitFor(() => expect(saved?.version).toBe(4));
  });

  it("says why the approval was refused", async () => {
    server.use(
      http.post("*/api/v1/contracts/:id/deviation-review", () =>
        HttpResponse.json(
          { status: 403, code: "DEVIATION_SELF_APPROVAL" },
          { status: 403 },
        ),
      ),
    );
    renderBox(contract(), "LEGAL_REVIEWER");
    const user = userEvent.setup();
    await user.click(screen.getByTestId("deviation-approve"));
    await user.click(
      await screen.findByRole("button", { name: "Duyệt ngoại lệ" }),
    );
    expect(
      await screen.findByText(
        "Người soạn hợp đồng không tự duyệt ngoại lệ của mình.",
      ),
    ).toBeInTheDocument();
  });

  it("shows who approved, and asks again once a term changed", () => {
    const approval = {
      decision: "APPROVED" as const,
      userId: "u-legal",
      name: "Lê Thu Hà",
      role: "LEGAL_REVIEWER",
      at: "2026-12-07T03:00:00.000Z",
      note: "Đã thương lượng",
      terms: [{ field: "graceDays" as const, actual: "12" }],
    };
    const { unmount } = renderBox(
      contract({ deviationReview: { ...approval, current: true } }),
    );
    expect(screen.getByTestId("deviation-status")).toHaveTextContent(
      "Lê Thu Hà đã duyệt ngoại lệ lúc",
    );
    unmount();
    renderBox(contract({ deviationReview: { ...approval, current: false } }));
    expect(screen.getByTestId("deviation-status")).toHaveTextContent(
      "Điều khoản đã đổi sau khi duyệt: cần duyệt lại.",
    );
  });

  it("lets a legal reviewer reject, only with a reason", async () => {
    let body: Record<string, unknown> = {};
    server.use(
      http.post(
        "*/api/v1/contracts/:id/deviation-review",
        async ({ request }) => {
          body = (await request.json()) as Record<string, unknown>;
          return ok({ ...contract(), version: 4 });
        },
      ),
    );
    renderBox(contract(), "ADMIN_AUDITOR");
    const user = userEvent.setup();
    await user.click(screen.getByTestId("deviation-reject"));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Từ chối" }));
    expect(await screen.findByTestId("deviation-missing")).toHaveTextContent(
      "Nhập lý do từ chối",
    );
    expect(body).toEqual({});
    await user.type(screen.getByTestId("deviation-note"), "Hạn quá ngắn");
    await user.click(within(dialog).getByRole("button", { name: "Từ chối" }));
    await waitFor(() =>
      expect(body).toEqual({
        version: 3,
        decision: "REJECT",
        note: "Hạn quá ngắn",
      }),
    );
  });

  it("tells the drafter why legal rejected, until the terms change", () => {
    renderBox(
      contract({
        deviationReview: {
          decision: "REJECTED",
          userId: "u-legal",
          name: "Lê Thu Hà",
          role: "LEGAL_REVIEWER",
          at: "2026-12-07T03:00:00.000Z",
          note: "Hạn quá ngắn",
          terms: [{ field: "graceDays", actual: "12" }],
          current: true,
        },
      }),
    );
    expect(screen.getByTestId("deviation-rejected")).toHaveTextContent(
      "Lê Thu Hà đã từ chối lúc",
    );
    expect(screen.getByTestId("deviation-rejected")).toHaveTextContent(
      "“Hạn quá ngắn”",
    );
  });

  it("drops the rejection once the terms changed since", () => {
    renderBox(
      contract({
        deviationReview: {
          decision: "REJECTED",
          userId: "u-legal",
          name: "Lê Thu Hà",
          role: "LEGAL_REVIEWER",
          at: "2026-12-07T03:00:00.000Z",
          note: "Hạn quá ngắn",
          terms: [{ field: "graceDays", actual: "12" }],
          current: false,
        },
      }),
    );
    expect(screen.getByTestId("term-warnings")).toBeInTheDocument();
    expect(screen.queryByTestId("deviation-rejected")).toBeNull();
  });

  it("shows nothing when every term meets the standard", () => {
    renderBox(contract({ termWarnings: [], deviationRequired: false }));
    expect(screen.queryByTestId("term-warnings")).toBeNull();
  });
});

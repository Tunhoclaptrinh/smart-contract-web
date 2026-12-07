import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "antd";
import { HttpResponse } from "msw";
import { renderWithApp, testUser } from "@/test/render";
import { http, ok, server } from "@/test/server";
import { DEFAULT_TERM_STANDARDS } from "../lib/standards";
import TermStandardsPage from "./TermStandardsPage";

const ADMIN = ["contract-templates:read", "contract-templates:update"];
const company = (more: Record<string, unknown> = {}) => ({
  id: "B010",
  version: 0,
  updatedAt: null,
  inherited: true,
  standards: DEFAULT_TERM_STANDARDS,
  default: DEFAULT_TERM_STANDARDS,
  ...more,
});

function renderPage(permissions = ADMIN) {
  return renderWithApp(
    <App>
      <TermStandardsPage />
    </App>,
    {
      path: "/platform/term-standards",
      user: testUser({ role: "ORG_ADMIN", permissions }),
    },
  );
}

describe("standard terms page", () => {
  it("shows each term with its standard, fallback and the zones a draft falls in", async () => {
    server.use(
      http.get("*/api/v1/templates/term-standards", () => ok(company())),
    );
    renderPage();
    const rows = await screen.findAllByTestId("term-standard");
    expect(rows).toHaveLength(4);
    expect(within(rows[0]).getByText("Phạt chậm mỗi ngày")).toBeVisible();
    expect(within(rows[0]).getByTestId("term-standard-input")).toHaveValue(
      "0.10",
    );
    const scale = within(rows[2]).getByTestId("term-scale");
    expect(scale).toHaveTextContent("đến 5 ngày");
    expect(scale).toHaveTextContent("trên 5 ngày đến 10 ngày: cần xem xét");
    expect(scale).toHaveTextContent("trên 10 ngày: không chấp nhận");
    expect(screen.getByText("Đang dùng mặc định")).toBeVisible();
    // Nothing of its own yet: nothing to reset.
    expect(screen.queryByTestId("setting-reset")).toBeNull();
  });

  it("saves the company's own set at version 0, an empty fallback as none", async () => {
    let body: Record<string, unknown> = {};
    server.use(
      http.get("*/api/v1/templates/term-standards", () => ok(company())),
      http.put("*/api/v1/templates/term-standards", async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>;
        return ok(
          company({ version: 1, inherited: false, standards: body.standards }),
        );
      }),
    );
    renderPage();
    const user = userEvent.setup();
    const rows = await screen.findAllByTestId("term-standard");
    const fallback = within(rows[3]).getByTestId("term-fallback-input");
    await user.clear(fallback);
    await user.type(
      within(rows[3]).getByTestId("term-note-input"),
      "Dưới 15 ngày thì hỏi kế toán trưởng.",
    );
    await user.click(screen.getByTestId("standards-save"));
    await waitFor(() => expect(body.version).toBe(0));
    expect((body.standards as unknown[])[3]).toEqual({
      field: "paymentTermDays",
      standard: "30",
      fallback: null,
      note: "Dưới 15 ngày thì hỏi kế toán trưởng.",
    });
    expect(
      await screen.findByText("Đã lưu điều khoản chuẩn"),
    ).toBeInTheDocument();
    expect(
      await screen.findByText("Đã đặt riêng cho công ty"),
    ).toBeInTheDocument();
  });

  it("refuses a fallback stricter than the standard before sending", async () => {
    let sent = false;
    server.use(
      http.get("*/api/v1/templates/term-standards", () => ok(company())),
      http.put("*/api/v1/templates/term-standards", () => {
        sent = true;
        return ok(company());
      }),
    );
    renderPage();
    const user = userEvent.setup();
    const rows = await screen.findAllByTestId("term-standard");
    const fallback = within(rows[0]).getByTestId("term-fallback-input");
    await user.clear(fallback);
    await user.type(fallback, "0.20");
    await user.click(screen.getByTestId("standards-save"));
    expect(
      await screen.findByText(/Mức chấp nhận được phải nới hơn/),
    ).toBeInTheDocument();
    expect(sent).toBe(false);
  });

  it("goes back to the platform's default after asking", async () => {
    let reset = false;
    server.use(
      http.get("*/api/v1/templates/term-standards", () =>
        ok(company({ version: 2, inherited: false })),
      ),
      http.delete("*/api/v1/templates/term-standards", () => {
        reset = true;
        return ok(company());
      }),
    );
    renderPage();
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("setting-reset"));
    await user.click(
      await screen.findByRole("button", { name: "Về mặc định" }),
    );
    await waitFor(() => expect(reset).toBe(true));
    expect(
      await screen.findByText("Đã quay về mặc định của nền tảng"),
    ).toBeInTheDocument();
  });

  it("says why the service refused the set", async () => {
    server.use(
      http.get("*/api/v1/templates/term-standards", () => ok(company())),
      http.put("*/api/v1/templates/term-standards", () =>
        HttpResponse.json(
          {
            status: 422,
            code: "UNPROCESSABLE",
            errors: [{ field: "standards.1.field", code: "TERM_DUPLICATE" }],
          },
          { status: 422 },
        ),
      ),
    );
    renderPage();
    const user = userEvent.setup();
    await screen.findAllByTestId("term-standard");
    await user.click(screen.getByTestId("standards-save"));
    expect(
      await screen.findByText("Mỗi điều khoản chỉ đặt một lần."),
    ).toBeInTheDocument();
  });

  it("shows a reader the terms without editing", async () => {
    server.use(
      http.get("*/api/v1/templates/term-standards", () => ok(company())),
    );
    renderPage(["contract-templates:read"]);
    await screen.findAllByTestId("term-standard");
    expect(screen.queryByTestId("standards-save")).toBeNull();
    expect(screen.queryByTestId("setting-history")).toBeNull();
  });
});

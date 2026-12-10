import i18n from "@/i18n";
import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderWithApp, testUser } from "@/test/render";
import { http, ok, fail, server } from "@/test/server";
import userEvent from "@testing-library/user-event";
import DashboardPage from "./DashboardPage";

describe("overview dashboard", () => {
  afterEach(() => vi.restoreAllMocks());
  it.each(["vi", "en"])(
    "translates unknown KPI counts and numeric plurals in %s",
    (lng) => {
      const t = i18n.getFixedT(lng, "dashboard");
      for (const key of ["paidHint", "payableHint"]) {
        expect(t(`kpi.${key}`, { count: "—", pct: "—" })).toContain("—");
        expect(t(`kpi.${key}`, { count: "—", pct: "—" })).not.toContain("kpi.");
      }
      if (lng === "en") {
        expect(t("kpi.paidHint", { count: 1, pct: 10 })).toBe(
          "10% of planned · 1 milestone",
        );
        expect(t("kpi.payableHint", { count: 2 })).toBe(
          "2 milestones await a payment order",
        );
      }
    },
  );
  it("reads the visible executions and lets the user browse the due calendar", async () => {
    const contract = {
      id: "c-1",
      code: "HD-2026-001",
      title: "Maintenance",
      valueVnd: "1000000000",
      buyer: { name: "Buyer" },
      supplier: { name: "Supplier" },
    };
    server.use(
      http.get("*/api/v1/audit/overview", () => ok({ unreadNotifications: 2 })),
      http.get("*/api/v1/notifications", () => ok({ items: [], total: 0 })),
      http.get("*/api/v1/executions", () =>
        ok({ items: [contract], total: 1 }),
      ),
      http.get("*/api/v1/executions/c-1", () =>
        ok({ contract, milestones: [] }),
      ),
    );
    renderWithApp(<DashboardPage />, {
      user: testUser({ permissions: ["contracts:read"] }),
    });

    expect(await screen.findByTestId("welcome-banner")).toHaveTextContent(
      "Nguyễn Văn An",
    );
    const calendar = screen.getByTestId("due-calendar");
    const before = calendar.textContent;
    fireEvent.click(
      within(calendar).getByRole("button", { name: /next month|tháng sau/i }),
    );
    expect(calendar.textContent).not.toBe(before);
    expect(screen.queryByTestId("banner-tasks")).not.toBeInTheDocument();
  });

  it("hides the calendar and avoids execution requests when access is absent", async () => {
    let executionRequests = 0;
    server.use(
      http.get("*/api/v1/audit/overview", () => ok({ unreadNotifications: 0 })),
      http.get("*/api/v1/notifications", () => ok({ items: [], total: 0 })),
      http.get("*/api/v1/executions", () => {
        executionRequests++;
        return ok({ items: [], total: 0 });
      }),
    );
    renderWithApp(<DashboardPage />);

    expect(await screen.findByTestId("banner-notices")).toBeInTheDocument();
    expect(screen.queryByTestId("due-calendar")).not.toBeInTheDocument();
    expect(executionRequests).toBe(0);
  });

  it("restores the missing tiles, responsive table and milestone breakdown without invented totals", async () => {
    const user = userEvent.setup();
    const contract = {
      id: "c-1",
      code: "HD-1",
      title: "Service",
      valueVnd: "9007199254740993",
      buyer: { name: "Buyer" },
      supplier: { name: "Supplier" },
      lifecycle: "ACTIVE",
    };
    server.use(
      http.get("*/api/v1/audit/overview", () => ok({ unreadNotifications: 0 })),
      http.get("*/api/v1/notifications", () => ok({ items: [], total: 0 })),
      http.get("*/api/v1/executions", () =>
        ok({ items: [contract], total: 1 }),
      ),
      http.get("*/api/v1/executions/c-1", () =>
        ok({ contract, milestones: [] }),
      ),
    );
    renderWithApp(<DashboardPage />, {
      user: testUser({ permissions: ["contracts:read"] }),
    });
    const table = await screen.findByTestId("dashboard-contracts");
    expect(table.querySelectorAll("thead th")).toHaveLength(3);
    expect(screen.getByTestId("dashboard-status")).toBeInTheDocument();
    expect(screen.getByTestId("kpi-paid")).toHaveTextContent("—");
    expect(screen.getByTestId("kpi-payable")).not.toHaveTextContent(
      "kpi.payableHint",
    );
    expect(screen.getByTestId("kpi-payable")).toHaveTextContent(
      /— (mốc chờ lệnh chi|milestones await a payment order)/,
    );
    await user.click(
      within(screen.getByTestId("dashboard-spread")).getByText(
        /Milestones|Mốc/i,
      ),
    );
    expect(screen.queryByTestId("dashboard-decisions")).not.toBeInTheDocument();
    expect(
      screen.getAllByText(/Unavailable:|Chưa khả dụng:/).length,
    ).toBeGreaterThan(0);
  });
  it("renders a retry state after a business error instead of stale totals", async () => {
    server.use(
      http.get("*/api/v1/audit/overview", () => fail(403, "FORBIDDEN")),
      http.get("*/api/v1/notifications", () => ok({ items: [], total: 0 })),
    );
    renderWithApp(<DashboardPage />);
    expect(
      await screen.findByRole("button", { name: /Retry|Thử lại/ }),
    ).toBeInTheDocument();
  });
  it("keeps export controls visible and disabled while export audit is unavailable", async () => {
    const user = userEvent.setup();
    server.use(
      http.get("*/api/v1/audit/overview", () => ok({ unreadNotifications: 0 })),
      http.get("*/api/v1/notifications", () => ok({ items: [], total: 0 })),
    );
    renderWithApp(<DashboardPage />);
    await screen.findByTestId("welcome-banner");
    await user.click(screen.getByTestId("dashboard-actions-more"));
    expect(screen.getByTestId("dashboard-print").closest("li")).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(screen.getByTestId("dashboard-csv").closest("li")).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  it("does not turn a failed task request into an empty successful inbox", async () => {
    server.use(
      http.get("*/api/v1/audit/overview", () => ok({ unreadNotifications: 0 })),
      http.get("*/api/v1/notifications", () => ok({ items: [], total: 0 })),
      http.get("*/api/v1/tasks", () => fail(403, "PERMISSION_DENIED")),
    );
    renderWithApp(<DashboardPage />, {
      user: testUser({ permissions: ["tasks:read"] }),
    });
    await screen.findByTestId("welcome-banner");
    expect(screen.queryByTestId("kpi-my-turn")).not.toBeInTheDocument();
    expect(
      await screen.findByText(i18n.t("btl.taskError", { ns: "dashboard" })),
    ).toBeVisible();
  });
});

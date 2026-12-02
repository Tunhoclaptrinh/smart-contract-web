import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderWithApp, testUser } from "@/test/render";
import { http, ok, server } from "@/test/server";
import DashboardPage from "./DashboardPage";

describe("overview dashboard", () => {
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
});

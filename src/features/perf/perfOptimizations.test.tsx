import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import ContractDetailPage from "@/features/milestones/pages/ContractDetailPage";
import ExecutionsPage from "@/features/milestones/pages/ExecutionsPage";
import { shouldVirtualizeMilestoneTable } from "@/features/milestones/api";
import { router } from "@/router";
import { renderWithApp, testUser } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";
import permissionsMatrix from "../../../packages/contracts/permissions.json";

describe("P5 performance optimizations", () => {
  beforeEach(() => {
    server.use(
      http.get("*/api/v1/permissions/effective", () => ok(permissionsMatrix)),
      http.get("*/api/v1/contracts/CT-FILTER", () =>
        fail(404, "CONTRACT_NOT_FOUND"),
      ),
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("lazy-loads /login and the authenticated AppLayout shell in the router", () => {
    const loginRoute = router.routes.find((route) => route.path === "/login");
    expect(typeof loginRoute?.lazy).toBe("function");

    const authShell = router.routes.find((route) =>
      route.children?.some((child) => typeof child.lazy === "function"),
    );
    expect(authShell).toBeDefined();
  });

  it("filters milestones on ContractDetailPage with deferred search and preserves virtualization threshold", async () => {
    expect(shouldVirtualizeMilestoneTable(199)).toBe(false);
    expect(shouldVirtualizeMilestoneTable(200)).toBe(true);

    server.use(
      http.get("*/api/v1/executions/CT-FILTER", () =>
        ok({
          contract: {
            id: "CT-FILTER",
            code: "CT-FILTER",
            title: "Hợp đồng kiểm thử lọc mốc",
            valueVnd: "5000000",
            buyer: { name: "Nova An" },
            supplier: { name: "Phú Minh" },
          },
          milestones: [
            {
              id: "m1",
              contractId: "CT-FILTER",
              sequence: 1,
              name: "Bàn giao đợt 1",
              status: "WAITING_EVIDENCE",
              dueDate: "2027-01-15",
              plannedVnd: "2000000",
              pending: [],
            },
            {
              id: "m2",
              contractId: "CT-FILTER",
              sequence: 2,
              name: "Nghiệm thu cuối",
              status: "COMPLETED",
              dueDate: "2027-02-15",
              plannedVnd: "3000000",
              pending: [],
            },
          ],
        }),
      ),
    );

    renderWithApp(
      <Routes>
        <Route
          path="/execution/contracts/:contractId"
          element={<ContractDetailPage />}
        />
      </Routes>,
      {
        user: testUser({ permissions: ["contracts:read"] }),
        path: "/execution/contracts/CT-FILTER",
      },
    );

    expect(
      await screen.findByText(/Mốc 1 · Bàn giao đợt 1/),
    ).toBeInTheDocument();
    expect(screen.getByText(/Mốc 2 · Nghiệm thu cuối/)).toBeInTheDocument();

    const searchBox = screen.getByRole("searchbox");
    await act(async () => {
      fireEvent.change(searchBox, { target: { value: "Nghiệm thu" } });
    });

    await waitFor(() => {
      expect(
        screen.queryByText(/Mốc 1 · Bàn giao đợt 1/),
      ).not.toBeInTheDocument();
      expect(screen.getByText(/Mốc 2 · Nghiệm thu cuối/)).toBeInTheDocument();
    });
  });

  it("debounces search queries on ExecutionsPage before fetching", async () => {
    const queries: string[] = [];
    server.use(
      http.get("*/api/v1/executions", ({ request }) => {
        queries.push(new URL(request.url).searchParams.get("search") ?? "");
        return ok({ items: [], total: 0, page: 1, limit: 20 });
      }),
    );

    renderWithApp(<ExecutionsPage />, {
      user: testUser({ permissions: ["contracts:read"] }),
    });

    await waitFor(() => expect(queries.length).toBeGreaterThanOrEqual(1));
    const input = screen.getByRole("searchbox");

    await act(async () => {
      fireEvent.change(input, { target: { value: "Nova" } });
    });
    // Debounce window (250 ms) has not elapsed synchronously right after typing.
    expect(queries).not.toContain("Nova");

    await waitFor(() => expect(queries).toContain("Nova"));
  });
});

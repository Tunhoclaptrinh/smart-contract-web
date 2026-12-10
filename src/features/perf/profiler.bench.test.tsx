import { Profiler, type ProfilerOnRenderCallback } from "react";
import { writeFileSync, mkdirSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import permissionsMatrix from "../../../packages/contracts/permissions.json";
import ContractDetailPage from "@/features/milestones/pages/ContractDetailPage";
import ContractListPage from "@/features/contracts/pages/ContractListPage";
import ActivityLogPage from "@/features/audit/ActivityLogPage";
import { renderWithApp, testUser } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";

interface CommitRecord {
  id: string;
  phase: "mount" | "update" | "nested-update";
  actualDurationMs: number;
  baseDurationMs: number;
}

function makeMilestones(count: number) {
  return Array.from({ length: count }, (_, i) => ({
    id: `m-${i + 1}`,
    contractId: "CT-1000",
    sequence: i + 1,
    name: `Mốc thanh toán số ${i + 1}`,
    status:
      i % 3 === 0
        ? "WAITING_EVIDENCE"
        : i % 3 === 1
          ? "WAITING_APPROVAL"
          : "COMPLETED",
    dueDate: "2027-06-30",
    plannedVnd: "1000000",
    pending: [
      {
        key: `k-${i}`,
        kind: "EVIDENCE",
        state: i % 2 === 0 ? "BLOCKING" : "DONE",
        side: "SUPPLIER",
        subject: "DELIVERY",
      },
    ],
  }));
}

function makeContracts(count: number) {
  return Array.from({ length: count }, (_, i) => ({
    id: `C-${i + 1}`,
    code: `B010-2026-${String(i + 1).padStart(4, "0")}`,
    title: `Hợp đồng cung cấp thiết bị đợt ${i + 1}`,
    state: i % 2 === 0 ? "DRAFT" : "AGREED",
    type: "GOODS_SUPPLY",
    organizationId: "B010",
    supplierId: "S015",
    valueVnd: "1000000000",
    startDate: "2026-12-01",
    endDate: "2027-06-30",
    version: 1,
    updatedAt: "2026-12-01T00:00:00.000Z",
  }));
}

function makeAuditEntries(count: number) {
  return Array.from({ length: count }, (_, i) => ({
    id: `a-${i + 1}`,
    source: i % 2 === 0 ? "contract" : "execution",
    seq: count - i,
    action: "UPDATE",
    resource: "contract-drafts",
    recordId: `B010-2026-${String(i + 1).padStart(4, "0")}`,
    createdAt: "2026-12-01T10:00:00.000Z",
    hash: "a".repeat(64),
  }));
}

const results: Record<
  string,
  {
    commits: number;
    totalActualMs: number;
    maxCommitMs: number;
    records: CommitRecord[];
  }
> = {};

function summarize(key: string, records: CommitRecord[]) {
  const totalActualMs = Number(
    records.reduce((sum, r) => sum + r.actualDurationMs, 0).toFixed(2),
  );
  const maxCommitMs = Number(
    Math.max(0, ...records.map((r) => r.actualDurationMs)).toFixed(2),
  );
  results[key] = {
    commits: records.length,
    totalActualMs,
    maxCommitMs,
    records,
  };
}

beforeEach(() => {
  server.use(
    http.get("*/api/v1/permissions/effective", () => ok(permissionsMatrix)),
    http.get("*/api/v1/contracts/CT-1000", () =>
      fail(404, "CONTRACT_NOT_FOUND"),
    ),
  );
});

describe("P5 React Profiler 1,000-row benchmark", () => {
  it("profiles ContractDetailPage with 1,000 milestones", async () => {
    const records: CommitRecord[] = [];
    const onRender: ProfilerOnRenderCallback = (
      id,
      phase,
      actualDuration,
      baseDuration,
    ) => {
      records.push({
        id,
        phase,
        actualDurationMs: Number(actualDuration.toFixed(2)),
        baseDurationMs: Number(baseDuration.toFixed(2)),
      });
    };

    const milestones = makeMilestones(1000);
    server.use(
      http.get("*/api/v1/executions/CT-1000", () =>
        ok({
          contract: {
            id: "CT-1000",
            code: "CT-1000",
            title: "Hợp đồng 1000 mốc",
            valueVnd: "1000000000",
            buyer: { name: "Nova An JSC" },
            supplier: { name: "Phú Minh Co" },
          },
          milestones,
        }),
      ),
    );

    const view = renderWithApp(
      <Profiler id="milestones-1000" onRender={onRender}>
        <Routes>
          <Route
            path="/execution/contracts/:contractId"
            element={<ContractDetailPage />}
          />
        </Routes>
      </Profiler>,
      {
        user: testUser({ permissions: ["contracts:read"] }),
        path: "/execution/contracts/CT-1000",
      },
    );

    await waitFor(() =>
      expect(screen.getByText(/Nova An JSC/)).toBeInTheDocument(),
    );
    // If milestone filter input exists (post-optimization), trigger filter typing + rerender
    const filterWrapper =
      screen.queryByRole("searchbox") ??
      screen.queryByTestId("milestone-search");
    const filterInput =
      filterWrapper instanceof HTMLInputElement
        ? filterWrapper
        : filterWrapper?.querySelector("input");
    if (filterInput) {
      await act(async () => {
        fireEvent.change(filterInput, {
          target: { value: "Mốc thanh toán số 99" },
        });
      });
      await waitFor(() =>
        expect(
          screen.getByText(/Mốc 990 · Mốc thanh toán số 990/),
        ).toBeInTheDocument(),
      );
    } else {
      view.rerender(
        <Profiler id="milestones-1000" onRender={onRender}>
          <Routes>
            <Route
              path="/execution/contracts/:contractId"
              element={<ContractDetailPage />}
            />
          </Routes>
        </Profiler>,
      );
    }

    summarize("milestones-1000", records);
    expect(records.length).toBeGreaterThan(0);
  });

  it("profiles ActivityLogPage with 1,000 audit entries", async () => {
    const records: CommitRecord[] = [];
    const onRender: ProfilerOnRenderCallback = (
      id,
      phase,
      actualDuration,
      baseDuration,
    ) => {
      records.push({
        id,
        phase,
        actualDurationMs: Number(actualDuration.toFixed(2)),
        baseDurationMs: Number(baseDuration.toFixed(2)),
      });
    };

    const entries = makeAuditEntries(1000);
    server.use(
      http.get("*/api/v1/audit-entries", () =>
        ok({
          items: entries,
          total: 1000,
          page: 1,
          limit: 1000,
          totalPages: 1,
        }),
      ),
    );

    const view = renderWithApp(
      <Profiler id="audit-1000" onRender={onRender}>
        <ActivityLogPage />
      </Profiler>,
      {
        user: testUser({
          role: "AUDITOR",
          permissions: ["audit-entries:read"],
        }),
      },
    );

    await waitFor(() =>
      expect(
        screen.getByText("B010-2026-0001", { exact: false }),
      ).toBeInTheDocument(),
    );
    view.rerender(
      <Profiler id="audit-1000" onRender={onRender}>
        <ActivityLogPage />
      </Profiler>,
    );

    summarize("audit-1000", records);
    expect(records.length).toBeGreaterThan(0);
  });

  it("profiles ContractListPage with 1,000 simulated rows", async () => {
    const records: CommitRecord[] = [];
    const onRender: ProfilerOnRenderCallback = (
      id,
      phase,
      actualDuration,
      baseDuration,
    ) => {
      records.push({
        id,
        phase,
        actualDurationMs: Number(actualDuration.toFixed(2)),
        baseDurationMs: Number(baseDuration.toFixed(2)),
      });
    };

    const rows = makeContracts(1000);
    server.use(
      http.get("*/api/v1/contracts", ({ request }) => {
        const u = new URL(request.url);
        const search = (u.searchParams.get("search") ?? "").toLowerCase();
        const filtered = search
          ? rows.filter((r) => r.title.toLowerCase().includes(search))
          : rows;
        return ok({
          items: filtered.slice(0, 20),
          total: filtered.length,
          page: 1,
          pageSize: 20,
        });
      }),
    );

    const view = renderWithApp(
      <Profiler id="contracts-1000" onRender={onRender}>
        <ContractListPage />
      </Profiler>,
      { user: testUser({ permissions: ["contracts:read"] }) },
    );

    await waitFor(() =>
      expect(screen.getByText("B010-2026-0001")).toBeInTheDocument(),
    );
    view.rerender(
      <Profiler id="contracts-1000" onRender={onRender}>
        <ContractListPage />
      </Profiler>,
    );

    summarize("contracts-1000", records);
    const out = process.env.PERF_PROFILER_OUT;
    if (out) {
      mkdirSync(out.replace(/\/[^/]+$/, ""), { recursive: true });
      writeFileSync(out, JSON.stringify(results, null, 2));
    }
    expect(records.length).toBeGreaterThan(0);
  });
});

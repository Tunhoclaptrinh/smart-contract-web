import type { ReactNode } from "react";
import { beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { App } from "antd";
import { MemoryRouter } from "react-router-dom";
import type {
  ApiEnvelope,
  ListPage,
  ListQuery,
  NextStep,
} from "@scw/contracts";
import { useListState, type ListResponse } from "@scw/ui";
import i18n from "@/i18n";
import type { ContractSummary } from "@/features/contracts/types";
import type { User } from "@/shared/api/types";
import {
  actorName,
  contractHeading,
  contractStatusTone,
  contractTitle,
  decisionTone,
  describeNext,
  eventClassTone,
  peopleOf,
  statusRepeatsDecision,
  statusTone,
} from "@/shared/lib/domain";
import { localList, useListQuery } from "@/shared/lib/useListQuery";
import { http, ok, server } from "@/test/server";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function isApiEnvelope<T>(
  value: unknown,
  guard: (inner: unknown) => inner is T,
): value is ApiEnvelope<T> {
  return (
    isRecord(value) &&
    typeof value.success === "boolean" &&
    "data" in value &&
    guard(value.data)
  );
}

export function isActor(value: unknown): value is User {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.email === "string" &&
    typeof value.role === "string" &&
    Array.isArray(value.permissions)
  );
}

export function isContractSummary(value: unknown): value is ContractSummary {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.code === "string" &&
    typeof value.valueVnd === "string" &&
    typeof value.state === "string"
  );
}

beforeEach(async () => {
  await i18n.changeLanguage("vi");
});

describe("domain workflow display helpers", () => {
  it("maps statuses, decisions, contract headings, actors, and next-step copy", () => {
    const t = i18n.t.bind(i18n);

    expect(statusTone.ELIGIBLE_FOR_PAYMENT).toBe("success");
    expect(decisionTone.PENALTY).toBe("orange");
    expect(contractStatusTone.AWAITING_SIGNATURE).toBe("indigo");
    expect(eventClassTone.REJECTION).toBe("danger");
    expect(statusRepeatsDecision("ON_HOLD", "HOLD")).toBe(true);
    expect(statusRepeatsDecision("WAITING_APPROVAL", "HOLD")).toBe(false);

    expect(contractTitle({ id: "CT0084", title: "Mua server - CT0084" })).toBe(
      "Mua server",
    );
    expect(contractTitle({ id: "CT0084", title: "CT0084" })).toBe("CT0084");
    expect(
      contractHeading({ id: "CT0084", title: "Mua server – CT0084" }),
    ).toBe("CT0084 · Mua server");

    const submitStep: NextStep = {
      kind: "SUBMIT",
      side: "SUPPLIER",
      eventTypes: ["DELIVERY"],
    };
    const approveStep: NextStep = {
      kind: "APPROVE",
      roles: ["FINANCE_APPROVER"],
    };
    expect(describeNext(t, submitStep).length).toBeGreaterThan(0);
    expect(describeNext(t, approveStep).length).toBeGreaterThan(0);
    expect(describeNext(t, { kind: "NONE" }).length).toBeGreaterThan(0);

    const people = peopleOf([
      { kind: "APPROVER", partyId: "P1", personName: "Lê Minh" },
      { kind: "SIGNER", partyId: "P2", personName: "Bỏ qua" },
    ]);
    expect(people.get("P1")).toBe("Lê Minh");
    expect(people.has("P2")).toBe(false);

    expect(
      actorName(
        t,
        {
          type: "APPROVER",
          partyId: "P1",
          approvalRole: null,
          name: "Fallback",
        },
        people,
      ),
    ).toBe("Lê Minh");
    expect(
      actorName(t, {
        type: "APPROVER",
        partyId: "UNKNOWN",
        approvalRole: "FINANCE_APPROVER",
        name: "Fallback",
      }),
    ).toBeTruthy();
    expect(
      actorName(t, {
        type: "SUPPLIER",
        partyId: "S1",
        approvalRole: null,
        name: "An",
      }),
    ).toBe("An");
  });
});

describe("useListQuery & schema type-guards + expectTypeOf", () => {
  interface Row {
    id: string;
    name: string;
    total: number;
  }

  it("syncs URL query, filters, fetches multiple pages for export all, and audits exports", async () => {
    const pages: Record<number, ListPage<Row>> = {
      1: {
        items: [{ id: "1", name: "Alpha", total: 10 }],
        page: 1,
        limit: 10,
        total: 2,
        totalPages: 2,
        scopeTotal: 2,
        facets: {},
      },
      2: {
        items: [{ id: "2", name: "Beta", total: 20 }],
        page: 2,
        limit: 10,
        total: 2,
        totalPages: 2,
        scopeTotal: 2,
        facets: {},
      },
    };
    let exportedBody: unknown;
    server.use(
      http.post("*/api/v1/exports", async ({ request }) => {
        exportedBody = await request.json();
        return ok({ recorded: true });
      }),
    );

    if (!URL.createObjectURL) {
      URL.createObjectURL = vi.fn(() => "blob:mock");
    }
    if (!URL.revokeObjectURL) {
      URL.revokeObjectURL = vi.fn();
    }

    const fetchFn = vi.fn(async (query: ListQuery) => pages[query.page ?? 1]);
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>
        <App>
          <MemoryRouter initialEntries={["/contracts?page=1"]}>
            {children}
          </MemoryRouter>
        </App>
      </QueryClientProvider>
    );

    const { result } = renderHook(
      () =>
        useListQuery<Row>({
          key: ["test-list"],
          fetch: fetchFn,
          sort: { by: "id", order: "asc" },
          syncUrl: true,
          auditExport: "contracts",
        }),
      { wrapper },
    );

    await waitFor(() => expect(result.current.data?.items).toHaveLength(1));
    expect(result.current.column("name").filterIcon).toBeDefined();

    act(() => {
      result.current.setFilter("status", ["DRAFT"]);
    });
    act(() => {
      result.current.setFilters({ status: ["AGREED"] });
    });

    const exporter = result.current.exporter(
      [{ key: "name", title: "Tên" }],
      {
        name: (r) => r.name,
      },
      "contracts",
    );

    await act(async () => {
      await exporter({ scope: "all", format: "json" });
    });

    expect(exportedBody).toEqual({
      source: "contracts",
      count: 2,
      format: "json",
      scope: "all",
      columns: ["name"],
    });

    await act(async () => {
      await exporter({ scope: "page", format: "csv" });
    });
  });

  it("provides localList sorting/filtering and strict generic hook types", async () => {
    const queryFn = localList<Row>(
      [
        { id: "1", name: "Beta", total: 20 },
        { id: "2", name: "Alpha", total: 10 },
      ],
      {
        fields: { name: { value: (r) => r.name, sort: true } },
        defaultSort: { by: "name", order: "asc" },
        search: (r) => [r.name],
      },
    );
    const res = await queryFn({ page: 1, limit: 10, search: "alpha" });
    expect(res.items.map((r) => r.name)).toEqual(["Alpha"]);

    // Compile-time generic type checks (expectTypeOf)
    type HookOut = ReturnType<typeof useListState<Row, ListResponse<Row>>>;
    expectTypeOf<HookOut["data"]>().toEqualTypeOf<
      ListResponse<Row> | undefined
    >();
    expectTypeOf<HookOut["filters"]>().toEqualTypeOf<
      Record<string, (string | number | boolean)[]>
    >();

    // Runtime type guards on API shapes
    expect(
      isApiEnvelope(
        {
          success: true,
          data: { id: "c1", code: "C-1", valueVnd: "1000", state: "DRAFT" },
        },
        isContractSummary,
      ),
    ).toBe(true);
    expect(
      isActor({
        id: "u1",
        email: "a@b.vn",
        role: "CONTRACT_OWNER",
        permissions: [],
      }),
    ).toBe(true);
    expect(isActor({ id: "u1" })).toBe(false);
  });
});

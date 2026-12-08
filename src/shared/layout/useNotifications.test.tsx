import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  QueryClient,
  QueryClientProvider,
  focusManager,
} from "@tanstack/react-query";
import { App } from "antd";
import { Provider as StoreProvider } from "react-redux";
import {
  MemoryRouter,
  RouterProvider,
  createMemoryRouter,
} from "react-router-dom";
import { AppLayout } from "./AppLayout";
import { NotificationDrawer } from "./NotificationDrawer";
import { useNotifications } from "./useNotifications";
import { getPendingTaskCount, getTaskInbox, listActivity } from "../api/domain";
import { listPendingTasks } from "../api/tasks.api";
import { SessionProvider } from "../auth/session";
import { signedIn } from "../state/sessionSlice";
import { createAppStore } from "../state/store";
import i18n from "@/i18n";
import { renderWithApp, testUser } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";

const SAMPLE_TASKS = [
  {
    id: "SUBMIT_EVIDENCE:m-1",
    kind: "SUBMIT_EVIDENCE",
    group: "MINE" as const,
    contractId: "c-101",
    contractTitle: "Cung cấp thiết bị mạng",
    milestoneId: "m-1",
    sequence: 1,
    dueDate: "2099-12-31",
    conditions: [
      {
        key: "ev-1",
        kind: "EVIDENCE" as const,
        state: "WAITING" as const,
        side: "SUPPLIER" as const,
        subject: null,
      },
    ],
  },
  {
    id: "FOLLOW_UP:m-2",
    kind: "FOLLOW_UP",
    group: "WAITING" as const,
    contractId: "c-101",
    contractTitle: "Cung cấp thiết bị mạng",
    milestoneId: "m-2",
    sequence: 2,
    dueDate: null,
    conditions: [],
  },
];

const SAMPLE_NOTIFICATIONS = [
  {
    id: "n-1",
    type: "CONTRACT_ACTIVATED",
    subject: { resource: "contract", id: "c-101" },
    createdAt: "2026-12-01T08:00:00.000Z",
    readAt: null,
  },
  {
    id: "n-2",
    type: "MILESTONE_APPROVED",
    subject: { resource: "milestone", id: "m-1" },
    createdAt: "2026-12-01T07:00:00.000Z",
    readAt: "2026-12-01T07:05:00.000Z",
  },
];

const SAMPLE_AUDIT_ENTRIES = [
  {
    id: "a-1",
    source: "execution" as const,
    seq: 42,
    prevHash: "0".repeat(64),
    hash: "a".repeat(64),
    action: "EVIDENCE_SUBMITTED",
    resource: "milestone",
    recordId: "c-101",
    createdAt: "2026-12-01T08:15:00.000Z",
    requestId: "req-1",
  },
];

function wrapHook() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <App>
        <MemoryRouter>{children}</MemoryRouter>
      </App>
    </QueryClientProvider>
  );
  return { client, wrapper };
}

function renderLayoutAtHome(
  user = testUser({ role: "CONTRACT_OWNER", permissions: ["tasks:read"] }),
  presentation?: import("./NotificationDrawer").NotificationPresentation,
) {
  const store = createAppStore();
  store.dispatch(signedIn(user));
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const router = createMemoryRouter(
    [
      {
        element: <AppLayout notificationPresentation={presentation} />,
        children: [
          { path: "/home", element: <div data-testid="home-body">ok</div> },
          {
            path: "/tasks",
            element: <div data-testid="notification-destination" />,
          },
        ],
      },
    ],
    { initialEntries: ["/home"] },
  );
  return render(
    <StoreProvider store={store}>
      <QueryClientProvider client={client}>
        <App>
          <SessionProvider>
            <RouterProvider router={router} />
          </SessionProvider>
        </App>
      </QueryClientProvider>
    </StoreProvider>,
  );
}

beforeEach(async () => {
  await i18n.changeLanguage("vi");
});

describe("OpenAPI replacements for legacy workflow endpoints", () => {
  it("fetches GET /tasks and maps Execution tasks to TaskRow (MINE vs WAITING)", async () => {
    const requestedUrls: string[] = [];
    server.use(
      http.get("*/api/v1/tasks", ({ request }) => {
        requestedUrls.push(request.url);
        return ok({
          items: SAMPLE_TASKS,
          total: 2,
          page: 1,
          limit: 20,
          totalPages: 1,
        });
      }),
    );

    const all = await getTaskInbox();
    expect(all).toHaveLength(2);
    expect(all[0]).toMatchObject({
      id: "SUBMIT_EVIDENCE:m-1",
      kind: "SUBMIT_EVIDENCE",
      contractId: "c-101",
      milestoneId: "m-1",
      sequence: 1,
      group: "MINE",
      href: "/submissions/m-1",
      badge: "YOUR_TURN",
    });

    const mineOnly = await listPendingTasks();
    expect(mineOnly.map((t) => t.id)).toEqual(["SUBMIT_EVIDENCE:m-1"]);

    const count = await getPendingTaskCount();
    expect(count).toBe(1);
    expect(requestedUrls.every((u) => u.includes("/api/v1/tasks?"))).toBe(true);
  });

  it("propagates errors cleanly from GET /tasks without unhandled rejection traps", async () => {
    server.use(
      http.get("*/api/v1/tasks", () => fail(500, "INTERNAL_SERVER_ERROR")),
      http.get("*/api/v1/notifications", () =>
        ok({ items: [], total: 0, page: 1, limit: 30, totalPages: 0 }),
      ),
    );

    await expect(getTaskInbox()).rejects.toMatchObject({
      code: "INTERNAL_SERVER_ERROR",
    });

    const { wrapper } = wrapHook();
    const { result } = renderHook(
      () =>
        useNotifications({
          id: "u-owner",
          permissions: ["tasks:read"],
        }),
      { wrapper },
    );

    await waitFor(() => expect(result.current.tasksLoading).toBe(false));
    expect(result.current.tasks).toEqual([]);
    expect(result.current.badge).toBe(0);
  });

  it("hides activity updates and does not call GET /audit-entries without audit-entries:read", async () => {
    const auditHits = vi.fn();
    server.use(
      http.get("*/api/v1/tasks", () =>
        ok({
          items: SAMPLE_TASKS,
          total: 2,
          page: 1,
          limit: 50,
          totalPages: 1,
        }),
      ),
      http.get("*/api/v1/notifications", () =>
        ok({
          items: SAMPLE_NOTIFICATIONS,
          total: 2,
          page: 1,
          limit: 30,
          totalPages: 1,
        }),
      ),
      http.get("*/api/v1/audit-entries", () => {
        auditHits();
        return ok({
          items: SAMPLE_AUDIT_ENTRIES,
          total: 1,
          page: 1,
          limit: 30,
          totalPages: 1,
        });
      }),
    );

    const { wrapper } = wrapHook();
    const { result } = renderHook(
      () =>
        useNotifications({
          id: "u-owner",
          permissions: ["tasks:read"],
        }),
      { wrapper },
    );

    await waitFor(() => expect(result.current.tasks).toHaveLength(1));
    await waitFor(() => expect(result.current.notifications).toHaveLength(2));
    expect(result.current.canUpdates).toBe(false);
    expect(result.current.updates).toEqual([]);
    expect(auditHits).not.toHaveBeenCalled();

    renderWithApp(
      <NotificationDrawer
        open
        userId="u-owner"
        permissions={["tasks:read"]}
        inboxPath="/tasks"
        feed={result.current}
        live="offline"
        onClose={() => {}}
      />,
    );
    expect(screen.queryByText("Cập nhật")).not.toBeInTheDocument();
  });

  it("loads GET /audit-entries when user has audit-entries:read and maps entries", async () => {
    let auditQuery = "";
    server.use(
      http.get("*/api/v1/tasks", () =>
        ok({ items: [], total: 0, page: 1, limit: 50, totalPages: 1 }),
      ),
      http.get("*/api/v1/notifications", () =>
        ok({ items: [], total: 0, page: 1, limit: 30, totalPages: 0 }),
      ),
      http.get("*/api/v1/audit-entries", ({ request }) => {
        auditQuery = request.url;
        return ok({
          items: SAMPLE_AUDIT_ENTRIES,
          total: 1,
          page: 1,
          limit: 30,
          totalPages: 1,
        });
      }),
    );

    const page = await listActivity({
      page: 2,
      limit: 15,
      filters: { source: ["execution"] },
    });
    expect(page.items).toHaveLength(1);
    expect(auditQuery).toContain("page=2");
    expect(auditQuery).toContain("limit=15");
    expect(auditQuery).toContain("source=execution");

    const { wrapper } = wrapHook();
    const { result } = renderHook(
      () =>
        useNotifications({
          id: "u-auditor",
          permissions: ["tasks:read", "audit-entries:read"],
        }),
      { wrapper },
    );

    await waitFor(() => expect(result.current.updates).toHaveLength(1));
    expect(result.current.canUpdates).toBe(true);
    expect(result.current.updates[0].contractCode).toBe("c-101");
  });

  it("loads notifications via GET /notifications and marks single item read via PATCH /notifications/:id/read", async () => {
    let patchedId = "";
    const state = SAMPLE_NOTIFICATIONS.map((n) => ({ ...n }));
    server.use(
      http.get("*/api/v1/tasks", () =>
        ok({ items: [], total: 0, page: 1, limit: 50, totalPages: 1 }),
      ),
      http.get("*/api/v1/notifications", () =>
        ok({
          items: state,
          total: state.length,
          page: 1,
          limit: 30,
          totalPages: 1,
        }),
      ),
      http.patch("*/api/v1/notifications/:id/read", ({ params }) => {
        patchedId = String(params.id);
        const found = state.find((n) => n.id === patchedId)!;
        found.readAt = "2026-12-01T09:00:00.000Z";
        return ok(found);
      }),
    );

    const { wrapper } = wrapHook();
    const { result } = renderHook(
      () =>
        useNotifications({
          id: "u-owner",
          permissions: ["tasks:read"],
        }),
      { wrapper },
    );

    await waitFor(() => expect(result.current.notifications).toHaveLength(2));
    expect(result.current.unread.has("n-1")).toBe(true);
    expect(result.current.unread.has("n-2")).toBe(false);

    act(() => {
      result.current.markNotificationRead("n-1");
    });

    await waitFor(() => expect(patchedId).toBe("n-1"));
    await waitFor(() => expect(result.current.hasUnread).toBe(false));
  });

  it("marks all unread notifications as read via PATCH /notifications/:id/read", async () => {
    const patchedIds: string[] = [];
    const items = [
      { ...SAMPLE_NOTIFICATIONS[0] },
      {
        id: "n-3",
        type: "PAYMENT_CONFIRMED",
        subject: { resource: "payment", id: "p-1" },
        createdAt: "2026-12-01T08:30:00.000Z",
        readAt: null,
      },
      { ...SAMPLE_NOTIFICATIONS[1] },
    ];
    server.use(
      http.get("*/api/v1/tasks", () =>
        ok({ items: [], total: 0, page: 1, limit: 50, totalPages: 1 }),
      ),
      http.get("*/api/v1/notifications", () =>
        ok({ items, total: items.length, page: 1, limit: 30, totalPages: 1 }),
      ),
      http.patch("*/api/v1/notifications/:id/read", ({ params }) => {
        const id = String(params.id);
        patchedIds.push(id);
        const target = items.find((item) => item.id === id)!;
        target.readAt = "2026-12-01T09:05:00.000Z";
        return ok(target);
      }),
    );

    const { wrapper } = wrapHook();
    const { result } = renderHook(
      () =>
        useNotifications({
          id: "u-owner",
          permissions: ["tasks:read"],
        }),
      { wrapper },
    );

    await waitFor(() => expect(result.current.unread.size).toBe(2));
    act(() => {
      result.current.markAllRead();
    });

    await waitFor(() => expect(patchedIds.sort()).toEqual(["n-1", "n-3"]));
    await waitFor(() => expect(result.current.hasUnread).toBe(false));
  });

  it("refetches notifications when the window regains focus", async () => {
    let calls = 0;
    server.use(
      http.get("*/api/v1/tasks", () =>
        ok({ items: [], total: 0, page: 1, limit: 50, totalPages: 1 }),
      ),
      http.get("*/api/v1/notifications", () => {
        calls += 1;
        return ok({ items: [], total: 0, page: 1, limit: 30, totalPages: 0 });
      }),
    );

    const { wrapper } = wrapHook();
    const { result } = renderHook(
      () =>
        useNotifications({
          id: "u-owner",
          permissions: ["tasks:read"],
        }),
      { wrapper },
    );

    await waitFor(() =>
      expect(result.current.notificationsLoading).toBe(false),
    );
    expect(calls).toBe(1);

    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });

    await waitFor(() => expect(calls).toBeGreaterThanOrEqual(2));
  });

  it("stops all API requests when signed out (empty user.id)", async () => {
    const anyHit = vi.fn();
    server.use(
      http.all("*", () => {
        anyHit();
        return ok({});
      }),
    );

    const { wrapper } = wrapHook();
    const { result } = renderHook(
      () =>
        useNotifications({
          id: "",
          permissions: ["tasks:read", "audit-entries:read"],
        }),
      { wrapper },
    );

    await new Promise((r) => setTimeout(r, 50));
    expect(result.current.canTasks).toBe(false);
    expect(result.current.canNotifications).toBe(false);
    expect(result.current.canUpdates).toBe(false);
    expect(anyHit).not.toHaveBeenCalled();
  });

  it("renders AppLayout and NotificationDrawer with zero legacy 404 requests under MSW onUnhandledRequest error", async () => {
    server.use(
      http.get("*/api/v1/auth/demo-accounts", () =>
        ok({ enabled: false, accounts: [], organizations: [] }),
      ),
      http.get("*/api/v1/tasks", () =>
        ok({
          items: SAMPLE_TASKS,
          total: 2,
          page: 1,
          limit: 50,
          totalPages: 1,
        }),
      ),
      http.get("*/api/v1/notifications", () =>
        ok({
          items: SAMPLE_NOTIFICATIONS,
          total: 2,
          page: 1,
          limit: 30,
          totalPages: 1,
        }),
      ),
    );

    renderLayoutAtHome();

    expect(await screen.findByTestId("home-body")).toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(screen.getByTestId("header-notifications"));

    expect(
      await screen.findByTestId("notifications-tasks"),
    ).toBeInTheDocument();
    await user.click(
      screen.getByText("Thông báo", {
        selector: ".ant-segmented-item-label *",
      }),
    );
    expect(
      await screen.findByTestId("notifications-notifications"),
    ).toBeInTheDocument();
    expect(screen.getByText("CONTRACT_ACTIVATED")).toBeInTheDocument();
    expect(screen.queryByTestId("notifications-live")).not.toBeInTheDocument();
  });

  it("uses the supplied notification label and destination", async () => {
    const target = vi.fn(async () => "/tasks");
    server.use(
      http.get("*/api/v1/notifications", () =>
        ok({
          items: [SAMPLE_NOTIFICATIONS[0]],
          total: 1,
          page: 1,
          limit: 30,
          totalPages: 1,
        }),
      ),
      http.patch("*/api/v1/notifications/n-1/read", () =>
        ok(SAMPLE_NOTIFICATIONS[0]),
      ),
    );
    renderLayoutAtHome(undefined, {
      describe: () => ({ title: "Có cập nhật", subject: undefined }),
      target,
    });
    const user = userEvent.setup();
    await user.click(screen.getByTestId("header-notifications"));
    await user.click(
      await screen.findByText("Thông báo", {
        selector: ".ant-segmented-item-label *",
      }),
    );
    await user.click(
      await screen.findByRole("button", { name: /Có cập nhật/ }),
    );
    expect(
      await screen.findByTestId("notification-destination"),
    ).toBeInTheDocument();
    expect(target).toHaveBeenCalledOnce();
  });

  it("handles window focus event inside AppLayout without opening /notifications/stream", async () => {
    let notifCalls = 0;
    server.use(
      http.get("*/api/v1/auth/demo-accounts", () =>
        ok({ enabled: false, accounts: [], organizations: [] }),
      ),
      http.get("*/api/v1/tasks", () =>
        ok({ items: [], total: 0, page: 1, limit: 50, totalPages: 1 }),
      ),
      http.get("*/api/v1/notifications", () => {
        notifCalls += 1;
        return ok({ items: [], total: 0, page: 1, limit: 30, totalPages: 0 });
      }),
    );

    renderLayoutAtHome();

    await screen.findByTestId("home-body");
    await waitFor(() => expect(notifCalls).toBe(1));

    act(() => {
      fireEvent(window, new Event("focus"));
    });

    await waitFor(() => expect(notifCalls).toBeGreaterThanOrEqual(2));
  });
});

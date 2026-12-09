import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import i18next from "i18next";
import { beforeEach, describe, expect, it } from "vitest";
import { renderWithApp, testUser } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";
import type { Role } from "@/shared/api/types";
import ActivityLogPage from "./ActivityLogPage";
import DashboardPage from "./DashboardPage";
import DlqPage from "./DlqPage";
import IntegrityPage, { chainStatus } from "./IntegrityPage";
import NotificationsPage from "./NotificationsPage";

const at = "2026-11-28T00:00:00.000Z";
const page = <T,>(items: T[]) => ({
  items,
  total: items.length,
  totalPages: items.length ? 1 : 0,
  page: 1,
  limit: 20,
});
const row = {
  id: "log1",
  source: "identity",
  seq: 1,
  action: "LOGIN",
  resource: "users",
  recordId: "u1",
  createdAt: at,
  requestId: "request-fixture-42",
  hash: "a".repeat(64),
  prevHash: "b".repeat(64),
};
const chain = {
  source: "identity" as const,
  ok: true,
  sealed: 1,
  head: null,
  firstBroken: null,
  anchor: null,
};
const dead = {
  id: "dead1",
  queue: "audit.all",
  eventType: "audit.entry",
  attempts: 3,
  parkedAt: at,
  replayable: false,
};
const notification = {
  id: "notice1",
  type: "signing.step_ready",
  subject: { resource: "signing", id: "s1" },
  createdAt: at,
  readAt: null,
};
const overview = {
  unreadNotifications: 4,
  auditEntries: null,
  deadLetters: null,
};

it("filters internal writes from the bounded journal preview and keeps a preview failure local", async () => {
  let previewRequests = 0;
  server.use(
    http.get("/api/v1/audit/overview", () =>
      ok({ ...overview, auditEntries: 12 }),
    ),
    http.get("/api/v1/audit-entries", ({ request }) => {
      expect(new URL(request.url).searchParams.get("limit")).toBe("30");
      previewRequests++;
      return previewRequests === 1
        ? fail(503, "UNAVAILABLE")
        : ok(
            page([
              {
                ...row,
                id: "internal",
                action: "SYSTEM_WRITE",
                recordId: "hidden-record",
              },
              { ...row, eventSource: "contract" },
            ]),
          );
    }),
  );
  renderWithApp(<DashboardPage />, {
    user: testUser({
      role: "ADMIN_AUDITOR",
      permissions: ["audit-entries:read"],
    }),
  });
  expect(screen.getByText("Recent audit activity")).toBeInTheDocument();
  expect(screen.getByRole("region", { name: "Overview" })).toHaveAttribute(
    "aria-busy",
    "true",
  );
  await userEvent.click(
    await screen.findByRole("button", { name: "Try again" }),
  );
  expect(await screen.findByText("users · u1")).toBeInTheDocument();
  expect(screen.getByText("contract")).toBeVisible();
  expect(screen.queryByText(/hidden-record/)).not.toBeInTheDocument();
  expect(
    screen.queryByRole("link", { name: /verify hash chains/i }),
  ).not.toBeInTheDocument();
});

it("shows the DLQ action to system administrators without requesting audit records", async () => {
  server.use(
    http.get("/api/v1/audit/overview", () =>
      ok({ ...overview, deadLetters: 3 }),
    ),
    http.get("/api/v1/audit-entries", () => {
      throw new Error("Unexpected journal request");
    }),
  );
  renderWithApp(<DashboardPage />, {
    user: testUser({ role: "SYSTEM_ADMIN", permissions: ["dlq:manage"] }),
  });
  expect(
    await screen.findByRole("link", { name: /inspect failed messages/i }),
  ).toHaveAttribute("href", "/audit/dlq");
  expect(await screen.findByText("3")).toBeVisible();
  expect(screen.queryByText("Recent audit activity")).not.toBeInTheDocument();
});

beforeEach(async () => {
  await i18next.changeLanguage("en");
});

const screens = [
  {
    name: "Audit journal",
    component: ActivityLogPage,
    role: "AUDITOR",
    route: "/audit-entries",
    sample: page([row]),
    marker: "Sign in",
  },
  {
    name: "Integrity check",
    component: IntegrityPage,
    role: "AUDITOR",
    route: "/audit/verify",
    sample: { chains: [chain] },
    marker: "Valid",
  },
  {
    name: "Dead-letter queue",
    component: DlqPage,
    role: "SYSTEM_ADMIN",
    route: "/dlq",
    sample: page([dead]),
    marker: "audit.all",
  },
  {
    name: "Notifications",
    component: NotificationsPage,
    role: "SUPPLIER",
    route: "/notifications",
    sample: page([notification]),
    marker: "Ready for your signature",
  },
  {
    name: "Overview",
    component: DashboardPage,
    role: "SUPPLIER",
    route: "/audit/overview",
    sample: overview,
    marker: "Unread notifications",
  },
] satisfies {
  name: string;
  component: React.ComponentType;
  role: Role;
  route: string;
  sample: unknown;
  marker: string;
}[];

describe.each(screens)(
  "$name",
  ({ name, component: Component, role, route, sample, marker }) => {
    const mount = () =>
      renderWithApp(<Component />, { user: testUser({ role }) });
    const path = "/api/v1" + route;

    it("shows a localized page title", async () => {
      server.use(http.get(path, () => ok(sample)));
      mount();
      expect(screen.getByRole("heading", { name })).toBeInTheDocument();
      await screen.findByText(marker);
    });

    it("displays data returned by the API", async () => {
      server.use(http.get(path, () => ok(sample)));
      mount();
      expect(await screen.findByText(marker)).toBeInTheDocument();
    });

    it("shows a recoverable business error", async () => {
      server.use(http.get(path, () => fail(403, "PERMISSION_DENIED")));
      mount();
      expect(
        await screen.findByText("Could not load data. Try again."),
      ).toBeInTheDocument();
    });

    it("reloads after a failed request", async () => {
      let requests = 0;
      server.use(
        http.get(path, () =>
          ++requests === 1 ? fail(400, "INVALID_PAGINATION") : ok(sample),
        ),
      );
      mount();
      await screen.findByText("Could not load data. Try again.");
      await userEvent.click(screen.getByRole("button", { name: "Reload" }));
      expect(await screen.findByText(marker)).toBeInTheDocument();
      expect(requests).toBe(2);
    });
  },
);

it("passes the selected source to the journal API", async () => {
  let source: string | null = null;
  server.use(
    http.get("/api/v1/audit-entries", ({ request }) => {
      source = new URL(request.url).searchParams.get("source");
      return ok(page([row]));
    }),
  );
  renderWithApp(<ActivityLogPage />, {
    user: testUser({ role: "ADMIN_AUDITOR" }),
  });
  await screen.findByText("Sign in");
  await userEvent.click(
    screen.getByRole("combobox", { name: "Source service" }),
  );
  await userEvent.click(await screen.findByText("contract"));
  await expect.poll(() => source).toBe("contract");
});

it("opens audit metadata and keeps the full request ID and hashes available", async () => {
  server.use(http.get("/api/v1/audit-entries", () => ok(page([row]))));
  renderWithApp(<ActivityLogPage />, { user: testUser({ role: "AUDITOR" }) });
  await userEvent.click(
    await screen.findByRole("button", { name: "View details" }),
  );
  expect(
    await screen.findByRole("dialog", { name: "Audit record details" }),
  ).toBeInTheDocument();
  expect(screen.getByText(row.requestId)).toBeInTheDocument();
  expect(screen.getByText(row.prevHash)).toBeInTheDocument();
});

it("copies the full journal hash and distinguishes an invalid, different and matching reference", async () => {
  const user = userEvent.setup();
  server.use(http.get("/api/v1/audit-entries", () => ok(page([row]))));
  renderWithApp(<ActivityLogPage />, { user: testUser({ role: "AUDITOR" }) });
  await user.click(await screen.findByRole("button", { name: "View details" }));
  await user.click(
    await screen.findByRole("button", { name: "Copy record hash" }),
  );
  await expect.poll(() => navigator.clipboard.readText()).toBe(row.hash);
  await user.click(screen.getByRole("button", { name: "Compare record hash" }));
  const input = await screen.findByRole("textbox", { name: /reference hash/i });
  const check = screen.getByRole("button", { name: "Compare hashes" });
  await user.type(input, "abc");
  await user.click(check);
  expect(
    await screen.findByText(/exactly 64 hexadecimal/i),
  ).toBeInTheDocument();
  await user.clear(input);
  await user.paste("b".repeat(64));
  await user.click(check);
  expect(await screen.findByText("The hashes differ")).toBeInTheDocument();
  await user.clear(input);
  await user.paste(` ${row.hash.toUpperCase()} `);
  await user.click(check);
  expect(await screen.findByText("The hashes match")).toBeInTheDocument();
});

it("requests the next journal page from the server", async () => {
  server.use(
    http.get("/api/v1/audit-entries", ({ request }) => {
      const current = Number(new URL(request.url).searchParams.get("page"));
      const entry =
        current === 1 ? row : { ...row, id: "log2", action: "LOGOUT" };
      return ok({ ...page([entry]), page: current, total: 21, totalPages: 2 });
    }),
  );
  const { container } = renderWithApp(<ActivityLogPage />, {
    user: testUser({ role: "AUDITOR" }),
  });
  await screen.findByText("Sign in");
  const nextPage = container.querySelector(".ant-pagination-next button");
  if (!nextPage) throw new Error("Journal did not render a next-page control");
  await userEvent.click(nextPage);
  expect(await screen.findByText("Sign out")).toBeInTheDocument();
});

it("uses server sealing results for integrity statuses", () => {
  expect(chainStatus(chain)).toBe("valid");
  expect(chainStatus({ ...chain, sealed: 0 })).toBe("unknown");
  expect(chainStatus({ ...chain, ok: false })).toBe("broken");
});

it("keeps replay disabled for messages the backend cannot requeue", async () => {
  server.use(http.get("/api/v1/dlq", () => ok(page([dead]))));
  renderWithApp(<DlqPage />, { user: testUser({ role: "SYSTEM_ADMIN" }) });
  expect(await screen.findByRole("button", { name: "Replay" })).toBeDisabled();
});

it("marks a notification read and refreshes the list", async () => {
  let read = false;
  server.use(
    http.get("/api/v1/notifications", () =>
      ok(page([{ ...notification, readAt: read ? at : null }])),
    ),
    http.patch("/api/v1/notifications/notice1/read", () => {
      read = true;
      return ok({ ...notification, readAt: at });
    }),
  );
  renderWithApp(<NotificationsPage />);
  await userEvent.click(
    await screen.findByRole("button", { name: "Mark as read" }),
  );
  expect(await screen.findByText("Read")).toBeInTheDocument();
});

it("hides counters the overview endpoint reports as out of scope", async () => {
  server.use(http.get("/api/v1/audit/overview", () => ok(overview)));
  renderWithApp(<DashboardPage />);
  expect(
    await screen.findByRole("link", { name: "Unread notifications" }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("link", { name: "Audit journal" }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("link", { name: "Dead-letter queue" }),
  ).not.toBeInTheDocument();
});

it("replays a delivery from the execution queue and reloads the list", async () => {
  const delivery = {
    ...dead,
    queue: "execution.contracts",
    parkedAt: null,
    replayable: true,
  };
  let replayed = false;
  server.use(
    http.get("/api/v1/dlq", () => ok(page(replayed ? [] : [delivery]))),
    http.post("/api/v1/dlq/dead1/replay", () => {
      replayed = true;
      return ok({ id: delivery.id, queue: delivery.queue });
    }),
  );
  renderWithApp(<DlqPage />, { user: testUser({ role: "SYSTEM_ADMIN" }) });
  await userEvent.click(await screen.findByRole("button", { name: "Replay" }));
  await userEvent.click(await screen.findByRole("button", { name: "OK" }));
  await expect.poll(() => replayed).toBe(true);
  await screen.findByText("Delivery replayed into execution.contracts.");
  await screen.findByText("No records yet");
});

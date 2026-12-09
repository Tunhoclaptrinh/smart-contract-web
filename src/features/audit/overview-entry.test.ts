import { screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it } from "vitest";
import { fail, http, ok, server } from "@/test/server";
import { openAuditOverview } from "./overview-entry";

const page = {
  items: [
    {
      id: "entry-1",
      source: "identity",
      action: "LOGIN_DEMO",
      resource: "users",
      recordId: "u-auditor",
      createdAt: "2026-12-09T04:00:00.000Z",
    },
  ],
  total: 1,
  page: 1,
  limit: 30,
  totalPages: 1,
};

beforeEach(() => {
  const root = document.createElement("div");
  root.id = "root";
  document.body.append(root);
  localStorage.setItem("scw.language", "vi");
});

afterEach(() => {
  document.getElementById("root")?.remove();
  localStorage.removeItem("scw.language");
});

it("renders real summary and journal results with the auditor's permitted actions", async () => {
  server.use(
    http.get("*/api/v1/auth/me", () =>
      ok({
        role: "AUDITOR",
        displayName: "Kiểm toán viên",
        permissions: ["audit-entries:read"],
      }),
    ),
    http.get("*/api/v1/audit/overview", () =>
      ok({ auditEntries: 123, unreadNotifications: 0 }),
    ),
    http.get("*/api/v1/audit-entries", () => ok(page)),
  );
  expect(await openAuditOverview()).toBe(true);
  expect(screen.getByRole("heading", { name: "Tổng quan" })).toBeVisible();
  expect(screen.getByText("123")).toBeVisible();
  expect(screen.getByText("Đăng nhập tài khoản demo")).toBeVisible();
  expect(screen.queryByRole("link", { name: /Kiểm tra toàn vẹn/ })).toBeNull();
});

it("falls back to the normal workspace if the journal rejects the viewer", async () => {
  server.use(
    http.get("*/api/v1/auth/me", () =>
      ok({
        role: "AUDITOR",
        displayName: "Kiểm toán viên",
        permissions: ["audit-entries:read"],
      }),
    ),
    http.get("*/api/v1/audit/overview", () =>
      ok({ auditEntries: null, unreadNotifications: 0 }),
    ),
    http.get("*/api/v1/audit-entries", () => fail(403, "PERMISSION_DENIED")),
  );
  expect(await openAuditOverview()).toBe(false);
  expect(screen.queryByRole("heading", { name: "Tổng quan" })).toBeNull();
});

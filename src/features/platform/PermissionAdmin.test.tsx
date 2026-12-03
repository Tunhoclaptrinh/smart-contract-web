import { beforeEach, describe, expect, expectTypeOf, it } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { PermissionMatrix } from "@scw/contracts";
import { ApiError } from "@scw/api-client";
import { platform } from "@/shared/api/platform";
import { permissionMatrixKey } from "@/shared/api/permissions.api";
import { Can, usePermission, withPermission } from "@/shared/auth/Can";
import { ApiForbiddenBoundary } from "@/shared/auth/Forbidden";
import { navByRole, navFor, routeAllowed } from "@/shared/layout/navConfig";
import { formatDateTime } from "@/shared/lib/format";
import { renderWithApp, testUser } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";
import fixture from "@/test/fixtures/permissions.json";
import PermissionMatrixPage from "./PermissionMatrixPage";

let matrix: PermissionMatrix;
let writes: unknown[];
const admin = testUser({
  role: "SYSTEM_ADMIN",
  permissions: ["administration:update"],
});
beforeEach(() => {
  matrix = structuredClone(fixture) as PermissionMatrix;
  matrix.roles = ["SYSTEM_ADMIN", "SUPPLIER"];
  matrix.modules = [
    {
      key: "contracts",
      permissions: [{ key: "contracts:read", grants: { SUPPLIER: "own" } }],
    },
    {
      key: "administration",
      permissions: [
        { key: "administration:update", grants: { SYSTEM_ADMIN: "all" } },
      ],
    },
  ];
  writes = [];
  server.use(
    http.get("*/api/v1/permissions/matrix", () => ok(matrix)),
    http.get("*/api/v1/permissions/effective", () => ok(matrix)),
    http.get("*/api/v1/permissions/matrix/history", () =>
      ok(
        writes.length
          ? [
              {
                id: "revision-1",
                version: 1,
                createdAt: "2026-12-01T10:00:00Z",
                actorId: admin.id,
                actorRole: "SYSTEM_ADMIN",
                reason: "Review access",
                changes: [
                  {
                    role: "SUPPLIER",
                    permissionKey: "contracts:read",
                    before: "own",
                    after: "org",
                  },
                ],
              },
            ]
          : [],
      ),
    ),
    http.put(
      "*/api/v1/permissions/matrix/:role/:permissionKey",
      async ({ request, params }) => {
        const body = (await request.json()) as {
          scope: "org";
          version: number;
          reason: string;
        };
        writes.push(body);
        const permission = matrix.modules
          .flatMap((m) => m.permissions)
          .find((p) => p.key === params.permissionKey)!;
        permission.grants[params.role as "SUPPLIER"] = body.scope;
        matrix.version++;
        return ok(matrix);
      },
    ),
    http.post("*/api/v1/permissions/matrix/reset", async ({ request }) => {
      writes.push(await request.json());
      matrix.version++;
      return ok(matrix, { status: 201 });
    }),
  );
});
async function chooseScope(permission: string, scope: string) {
  const ui = userEvent.setup();
  await ui.click(
    await screen.findByRole("combobox", {
      name: new RegExp(
        `${permission.startsWith("administration:") ? "Quản trị hệ thống" : "Nhà cung cấp"} · ${permission}$`,
      ),
    }),
  );
  await ui.click(
    await screen.findByText(scope, {
      selector: ".ant-select-item-option-content",
    }),
  );
  return ui;
}
function mount() {
  return renderWithApp(<PermissionMatrixPage />, {
    user: admin,
    path: "/platform/permissions",
  });
}

describe("permission administration", () => {
  it("renders the API matrix with role columns, colored scopes and history", async () => {
    mount();
    expect(await screen.findByText("Xem hợp đồng")).toBeInTheDocument();
    expect(screen.getByText("Lịch sử thay đổi")).toBeInTheDocument();
    expect(screen.getByText("Phiên bản 0")).toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { name: /Nhà cung cấp · contracts:read$/ }),
    ).toHaveAttribute("aria-label", expect.stringContaining("contracts:read"));
  });
  it("requires a reason and confirms one cell before saving and reloading history", async () => {
    const { client } = mount();
    const ui = await chooseScope("contracts:read", "Trong tổ chức");
    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByRole("button", { name: "Lưu thay đổi" }),
    ).toBeDisabled();
    expect(writes).toHaveLength(0);
    await ui.type(within(dialog).getByRole("textbox"), "Review access");
    await ui.click(
      within(dialog).getByRole("button", { name: "Lưu thay đổi" }),
    );
    await waitFor(() =>
      expect(writes).toEqual([
        { scope: "org", reason: "Review access", version: 0 },
      ]),
    );
    expect(
      await screen.findByText("Review access", { selector: "td" }),
    ).toBeInTheDocument();
    expect(
      client.getQueryData<PermissionMatrix>(permissionMatrixKey(admin.id))
        ?.version,
    ).toBe(1);
  });
  it("cancel leaves a cell unchanged without any write", async () => {
    mount();
    const ui = await chooseScope("contracts:read", "Trong tổ chức");
    await ui.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Huỷ",
      }),
    );
    expect(writes).toHaveLength(0);
  });
  it("displays the last SYSTEM_ADMIN protection returned by the API", async () => {
    server.use(
      http.put("*/api/v1/permissions/matrix/:role/:permissionKey", () =>
        fail(409, "LAST_SYSTEM_ADMIN_PROTECTED"),
      ),
    );
    mount();
    const ui = await chooseScope("administration:update", "Không cấp");
    const dialog = await screen.findByRole("dialog");
    await ui.type(within(dialog).getByRole("textbox"), "Remove grant");
    await ui.click(
      within(dialog).getByRole("button", { name: "Lưu thay đổi" }),
    );
    expect(
      await screen.findByText(
        "Không thể tước quyền quản trị của SYSTEM_ADMIN cuối cùng.",
      ),
    ).toBeInTheDocument();
  });
  it("filters the matrix by module", async () => {
    mount();
    const ui = userEvent.setup();
    await screen.findByText("Xem hợp đồng");
    await ui.click(screen.getByRole("tab", { name: "Quản trị" }));
    await waitFor(() =>
      expect(screen.queryByText("Xem hợp đồng")).not.toBeInTheDocument(),
    );
  });
  it("reset needs two confirmations and a reason before sending the version", async () => {
    mount();
    const ui = userEvent.setup();
    await screen.findByText("Xem hợp đồng");
    await ui.click(screen.getByRole("button", { name: "Khôi phục mặc định" }));
    expect(writes).toHaveLength(0);
    await ui.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Tiếp tục xác nhận",
      }),
    );
    await screen.findByRole("textbox", { name: "Lý do (bắt buộc)" });
    const finalDialog = screen.getByRole("dialog");
    expect(
      within(finalDialog).getByRole("button", { name: "Lưu thay đổi" }),
    ).toBeDisabled();
    await ui.type(within(finalDialog).getByRole("textbox"), "Restore defaults");
    await ui.click(
      within(finalDialog).getByRole("button", { name: "Lưu thay đổi" }),
    );
    await waitFor(() =>
      expect(writes).toEqual([{ reason: "Restore defaults", version: 0 }]),
    );
  });
  it("shows the shared forbidden block on a 403 from the matrix endpoint", async () => {
    server.use(
      http.get("*/api/v1/permissions/matrix", () =>
        fail(403, "PERMISSION_DENIED"),
      ),
    );
    mount();
    expect(await screen.findByTestId("forbidden")).toBeInTheDocument();
  });
});

describe("live authorization layers", () => {
  it("Can hides buttons when the effective API matrix revokes the session grant", async () => {
    const { client } = renderWithApp(
      <Can permission="administration:update">
        <button>Protected action</button>
      </Can>,
      { user: admin },
    );
    expect(
      screen.getByRole("button", { name: "Protected action" }),
    ).toBeInTheDocument();
    delete matrix.modules[1].permissions[0].grants.SYSTEM_ADMIN;
    await act(async () => {
      await client.invalidateQueries({
        queryKey: permissionMatrixKey(admin.id),
      });
    });
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "Protected action" }),
      ).not.toBeInTheDocument(),
    );
  });
  it("does not reuse session or cached grants when the matrix API fails", async () => {
    const { client } = renderWithApp(
      <Can permission="administration:update">
        <button>Protected action</button>
      </Can>,
      { user: admin },
    );
    server.use(
      http.get("*/api/v1/permissions/effective", () =>
        fail(503, "STORAGE_UNAVAILABLE"),
      ),
    );
    await act(async () => {
      await client.invalidateQueries({
        queryKey: permissionMatrixKey(admin.id),
      });
    });
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "Protected action" }),
      ).not.toBeInTheDocument(),
    );
  });
  it("withPermission blocks a page without its permission", () => {
    const Guarded = withPermission(
      () => <p>Restricted page</p>,
      "administration:update",
    );
    renderWithApp(<Guarded />, { user: testUser({ role: "SUPPLIER" }) });
    expect(screen.getByTestId("forbidden")).toBeInTheDocument();
    expect(screen.queryByText("Restricted page")).not.toBeInTheDocument();
  });
  it("menu and route permissions use the same grant from the matrix", () => {
    const paths = (permissions: string[]) =>
      navFor("SYSTEM_ADMIN", permissions).flatMap((s) =>
        s.items.flatMap(
          (item) => item.children?.map((child) => child.to) ?? item.to,
        ),
      );
    expect(paths([])).not.toContain("/platform/permissions");
    expect(paths(["administration:update"])).toContain("/platform/permissions");
    expect(routeAllowed("/platform/permissions", [])).toBe(false);
    expect(
      routeAllowed("/platform/permissions", ["administration:update"]),
    ).toBe(true);
  });
  it("a newly granted screen is visible even when it was registered under another role", () => {
    const previous = navByRole.AUDITOR;
    navByRole.AUDITOR = previous.map((section) => ({
      ...section,
      items: section.items.map((item) =>
        item.key === "platform"
          ? {
              ...item,
              children: [
                ...(item.children ?? []),
                { to: "/audit/dlq", labelKey: "test.dlq" },
              ],
            }
          : item,
      ),
    }));
    try {
      const paths = navFor("SUPPLIER", ["dlq:manage"]).flatMap((section) =>
        section.items.flatMap(
          (item) => item.children?.map((child) => child.to) ?? item.to,
        ),
      );
      expect(paths).toContain("/audit/dlq");
      const denied = navFor("SUPPLIER", []).flatMap((section) =>
        section.items.flatMap(
          (item) => item.children?.map((child) => child.to) ?? item.to,
        ),
      );
      expect(denied).not.toContain("/audit/dlq");
    } finally {
      navByRole.AUDITOR = previous;
    }
  });
  it("an API 403 replaces page content with the common forbidden block", async () => {
    server.use(
      http.get("*/api/v1/protected", () => fail(403, "PERMISSION_DENIED")),
    );
    renderWithApp(
      <ApiForbiddenBoundary>
        <p>Page content</p>
      </ApiForbiddenBoundary>,
    );
    await act(async () => {
      await expect(platform.get("/protected")).rejects.toBeInstanceOf(ApiError);
    });
    expect(await screen.findByTestId("forbidden")).toBeInTheDocument();
    expect(screen.queryByText("Page content")).not.toBeInTheDocument();
  });
  it("the permission hook accepts generic string unions and returns a boolean", () => {
    expectTypeOf<
      ReturnType<typeof usePermission<"users:read" | "users:create">>
    >().toEqualTypeOf<boolean>();
  });
});

describe("permission history and narrow screens", () => {
  const revision = {
    id: "revision-7",
    version: 7,
    createdAt: "2026-12-01T10:00:00Z",
    actorId: "u-sysadmin",
    actorRole: "SYSTEM_ADMIN",
    reason: "Quarterly review",
    changes: [],
  };
  function history(user: ReturnType<typeof testUser>) {
    server.use(
      http.get("*/api/v1/permissions/matrix/history", () => ok([revision])),
    );
    return renderWithApp(<PermissionMatrixPage />, {
      user,
      path: "/platform/permissions",
    });
  }
  it("names who changed a permission and writes the date like other tables", async () => {
    const asked: string[] = [];
    server.use(
      http.get("*/api/v1/resources/users", ({ request }) => {
        asked.push(new URL(request.url).searchParams.get("filters") ?? "");
        return ok({
          items: [{ id: "u-sysadmin", displayName: "Trịnh Hoài Phương" }],
          total: 1,
          page: 1,
          limit: 100,
          totalPages: 1,
        });
      }),
    );
    history(
      testUser({
        role: "SYSTEM_ADMIN",
        permissions: ["administration:update", "users:read"],
      }),
    );
    expect(
      await screen.findByText("Trịnh Hoài Phương (Quản trị hệ thống)"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(formatDateTime(revision.createdAt)),
    ).toBeInTheDocument();
    // One lookup names the actor; the other lists every account to count holders.
    expect(asked).toContain('{"id":["u-sysadmin"]}');
  });
  it("keeps the recorded id for someone who may not read accounts", async () => {
    history(admin);
    expect(
      await screen.findByText("u-sysadmin (Quản trị hệ thống)"),
    ).toBeInTheDocument();
  });
  it("pins the permission column on a wide screen", async () => {
    const stub = window.matchMedia;
    window.matchMedia = (query: string) => ({ ...stub(query), matches: true });
    try {
      mount();
      await screen.findByText("Xem hợp đồng");
      expect(document.querySelector("table col")).toHaveStyle({
        width: "240px",
      });
    } finally {
      window.matchMedia = stub;
    }
  });
  it("lists the matrix as cards on a phone, as CodeCash does", async () => {
    const stub = window.matchMedia;
    window.matchMedia = (query: string) => ({ ...stub(query), matches: false });
    try {
      mount();
      expect(await screen.findByText("Xem hợp đồng")).toBeInTheDocument();
      expect(
        screen.getByRole("combobox", {
          name: /Nhà cung cấp · contracts:read$/,
        }),
      ).toBeInTheDocument();
    } finally {
      window.matchMedia = stub;
    }
  });
});

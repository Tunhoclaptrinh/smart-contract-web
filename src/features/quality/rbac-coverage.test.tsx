import { useEffect } from "react";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { Route, Routes, type RouteObject } from "react-router-dom";
import type { Role } from "@scw/contracts";
import matrix from "@/test/fixtures/permissions.json";
import userEvent from "@testing-library/user-event";
import { router } from "@/router";
import { RequireAuth } from "@/shared/auth/RequireAuth";
import { AppLayout } from "@/shared/layout/AppLayout";
import {
  ROUTE_PERMISSIONS,
  navFor,
  routeAllowed,
} from "@/shared/layout/navConfig";
import { permissionMatrixKey } from "@/shared/api/permissions.api";
import i18n from "@/i18n";
import { renderWithApp, testUser } from "@/test/render";
import { http, ok, server } from "@/test/server";

// renderWithApp provides MemoryRouter; this layout only needs the idle navigation state.
vi.mock("react-router-dom", async (original) => ({
  ...(await original<typeof import("react-router-dom")>()),
  useNavigation: () => ({ state: "idle" }),
}));

const PUBLIC_ROUTES = [
  "/login",
  "/register",
  "/auth/callback",
  "/forgot-password",
  "/reset-password",
  "/accept-invitation",
  "/public/verify",
];
const ROLES = matrix.roles as Role[];
const permissions = matrix.modules.flatMap<{
  key: string;
  grants: Partial<Record<Role, string>>;
}>((module) => module.permissions);
const grants = (role: Role) =>
  permissions.filter((p) => role in p.grants).map((p) => p.key);
const registeredPaths = (routes: RouteObject[]): string[] =>
  routes.flatMap((r) => [
    ...(r.path === undefined ? [] : [r.path]),
    ...registeredPaths(r.children ?? []),
  ]);

// The effective-matrix fixture includes the service permissions added after the base catalogue.
// Sidebar expectations are independent of routeAllowed and the navigation implementation.
const MENU = [
  ["/dashboard", null, "dashboard:title"],
  ["/contracts", "contracts:read", "common:nav.contracts"],
  ["/contracts/new", "contracts:draft-write", "common:nav.upload"],
  ["/signing", "signing:verify", "signing:nav.signing"],
  ["/verify", "signing:verify", "common:nav.verify"],
  ["/execution/contracts", "contracts:read", "common:nav.execution"],
  ["/tasks", "tasks:read", "common:nav.tasks"],
  ["/approvals", "payments:transfer", "approvals:nav"],
  ...(registeredPaths(router.routes).includes("/decisions/evaluations")
    ? [
        [
          "/decisions/evaluations",
          "engine:read",
          "common:nav.decisionEvaluations",
        ] as const,
        [
          "/decisions/rule-sets",
          "engine:read",
          "common:nav.decisionRuleSets",
        ] as const,
      ]
    : []),
  ["/guide", null, "common:nav.guide"],
  // The profile ships on a separate feature branch; cover its menu when the route is present.
  ...(registeredPaths(router.routes).includes("/platform/organization-profile")
    ? [
        [
          "/platform/organization-profile",
          "organizations:read",
          "platform:organizationProfile.title",
        ] as const,
      ]
    : []),
  [
    "/platform/organizations",
    "organizations:read",
    "platform:resources.organizations",
  ],
  // The contract templates ship with the contracts branch; cover the menu when the route is present.
  ...(registeredPaths(router.routes).includes("/platform/contract-templates")
    ? [
        [
          "/platform/contract-templates",
          "contract-templates:update",
          "platform:resources.contract-templates",
        ] as const,
      ]
    : []),
  // Contract types with their milestone templates (contracts branch), when the route is present.
  ...(registeredPaths(router.routes).includes("/platform/contract-types")
    ? [
        [
          "/platform/contract-types",
          "contract-templates:update",
          "platform:resources.contract-types",
        ] as const,
      ]
    : []),
  // Approval tiers by contract value (contracts branch), when the route is present.
  ...(registeredPaths(router.routes).includes("/platform/approval-tiers")
    ? [
        [
          "/platform/approval-tiers",
          "contract-templates:update",
          "platform:resources.approval-tiers",
        ] as const,
      ]
    : []),
  // The company's standard terms (contracts branch), when the route is present.
  ...(registeredPaths(router.routes).includes("/platform/term-standards")
    ? [
        [
          "/platform/term-standards",
          "contract-templates:update",
          "platform:resources.term-standards",
        ] as const,
      ]
    : []),
  ["/platform/users", "users:read", "platform:resources.users"],
  ["/platform/settings", "settings:read", "platform:resources.settings"],
  ["/platform/audit", "audit:read", "platform:resources.audit"],
  [
    "/platform/permissions",
    "administration:update",
    "platform:permissions.title",
  ],
  ["/audit/overview", "audit-entries:read", "audit:tv6.overview"],
  ["/audit/entries", "audit-entries:read", "audit:tv6.entries"],
  ["/integrity", "audit-entries:verify", "audit:tv6.integrity"],
  ["/exceptions", "exceptions:read", "audit:exceptions.title"],
  ["/audit/dlq", "dlq:manage", "audit:tv6.dlq"],
  ["/audit/notifications", null, "audit:tv6.notifications"],
] as const;

beforeEach(async () => {
  await i18n.changeLanguage("vi");
  server.use(
    http.get("*/api/v1/auth/demo-accounts", () =>
      ok({ enabled: false, accounts: [], organizations: [] }),
    ),
    http.get("*/api/v1/notifications", () => ok({ items: [], total: 0 })),
    http.get("*/api/v1/tasks", () => ok({ items: [], total: 0 })),
    http.get("*/api/v1/audit-entries", () => ok({ items: [], total: 0 })),
  );
});
afterAll(() => router.dispose());

function Layout() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route path="*" element={<div />} />
      </Route>
    </Routes>
  );
}

function ProtectedProbe() {
  useEffect(() => {
    void fetch("/api/v1/rbac-protected-probe");
  }, []);
  return <div data-testid="protected-page" />;
}

function Guard() {
  return (
    <Routes>
      <Route element={<RequireAuth />}>
        <Route path="*" element={<ProtectedProbe />} />
      </Route>
    </Routes>
  );
}

describe("RBAC registration", () => {
  it("explicitly declares every actual page, except the seven public routes", () => {
    const paths = registeredPaths(router.routes);
    const declarations = ROUTE_PERMISSIONS.map(([path]) => path);
    expect(paths.filter((path) => PUBLIC_ROUTES.includes(path)).sort()).toEqual(
      [...PUBLIC_ROUTES].sort(),
    );
    expect(
      paths.filter(
        (path) => !PUBLIC_ROUTES.includes(path) && !declarations.includes(path),
      ),
    ).toEqual([]);
    expect(new Set(declarations).size).toBe(declarations.length);
    for (const [, permission] of ROUTE_PERMISSIONS)
      if (permission !== null)
        expect(permissions.map((p) => p.key)).toContain(permission);
  });

  it("keeps specific permissions ahead of general contract and account routes", () => {
    for (const [path, permission] of [
      ["/contracts/new", "contracts:draft-write"],
      ["/contracts/c-1/digitize", "contracts:digitize"],
      ["/account/invite", "users:create"],
      ["/approvals/c-1/2", "approvals:read"],
    ]) {
      expect(routeAllowed(path, [])).toBe(false);
      expect(routeAllowed(path, [permission])).toBe(true);
      expect(routeAllowed(path, ["contracts:read"])).toBe(false);
    }
  });

  it.each(ROLES)(
    "shows exactly the granted sidebar destinations for %s",
    (role) => {
      const allowed = grants(role);
      const actual = navFor(role, allowed).flatMap((s) =>
        s.items.flatMap((item) => item.children?.map((c) => c.to) ?? [item.to]),
      );
      const expected = MENU.filter(
        ([, permission]) => permission === null || allowed.includes(permission),
      ).map(([path]) => path);
      expect(actual.sort()).toEqual(expected.sort());
    },
  );

  it.each(ROLES)(
    "renders the real menu with the matrix grants for %s",
    async (role) => {
      const allowed = grants(role);
      renderWithApp(<Layout />, {
        path: "/dashboard",
        user: testUser({ role, permissions: allowed }),
      });
      await userEvent.setup().click(
        screen.getByRole("button", {
          name: i18n.t("common:topbar.openMenu"),
        }),
      );
      const menu = await screen.findByRole("menu", {
        name: i18n.t("common:nav.label"),
      });
      for (const [, permission, label] of MENU) {
        const item = within(menu).queryByText(i18n.t(label), { exact: true });
        if (permission === null || allowed.includes(permission))
          expect(item, label).toBeInTheDocument();
        else expect(item, label).not.toBeInTheDocument();
      }
    },
  );

  it.each(ROLES)(
    "blocks a direct forbidden route before page effects for %s",
    async (role) => {
      const allowed = grants(role);
      const denied = MENU.find(
        ([, permission]) =>
          permission !== null && !allowed.includes(permission),
      );
      expect(denied).toBeDefined();
      let requests = 0;
      server.use(
        http.get("*/api/v1/rbac-protected-probe", () => {
          requests++;
          return ok({});
        }),
      );
      renderWithApp(<Guard />, {
        path: denied![0],
        user: testUser({ role, permissions: allowed }),
      });
      expect(await screen.findByTestId("forbidden")).toBeInTheDocument();
      expect(screen.queryByTestId("protected-page")).not.toBeInTheDocument();
      expect(requests).toBe(0);
    },
  );

  it("blocks an already open route after MSW returns a revoked grant", async () => {
    server.use(
      http.get("*/api/v1/rbac-protected-probe", () => ok({})),
      http.get("*/api/v1/permissions/effective", () =>
        ok({ version: 1, roles: ROLES, modules: [] }),
      ),
    );
    const user = testUser({ permissions: ["contracts:read"] });
    const { client } = renderWithApp(<Guard />, { path: "/contracts", user });
    expect(await screen.findByTestId("protected-page")).toBeInTheDocument();
    await act(() =>
      client.invalidateQueries({ queryKey: permissionMatrixKey(user.id) }),
    );
    await waitFor(() =>
      expect(screen.getByTestId("forbidden")).toBeInTheDocument(),
    );
    expect(screen.queryByTestId("protected-page")).not.toBeInTheDocument();
  });
});

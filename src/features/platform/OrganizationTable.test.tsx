import { describe, expect, it } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { permissionMatrixKey } from "@/shared/api/permissions.api";
import { renderWithApp, testUser } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";
import { loadDefinitions } from "./lib/definitions";
import ResourcePage from "./ResourcePage";

const page = (items: unknown[]) => ({
  items,
  total: items.length,
  page: 1,
  limit: 20,
  totalPages: 1,
});
const organizations = [
  {
    id: "B010",
    name: "Nova An",
    code: "B010",
    kind: "BUYER",
    email: "contact@novaan.vn",
    taxCode: "0101234567",
    origin: "SEED",
    version: 1,
  },
  {
    id: "S015",
    name: "Phú Minh",
    code: "S015",
    kind: "SUPPLIER",
    origin: "APP",
    version: 1,
  },
];
const sysadmin = testUser({
  id: "u-sysadmin",
  role: "SYSTEM_ADMIN",
  organizationId: "OPS",
  permissions: ["organizations:read", "users:read", "settings:read"],
});

/** The gateway as it is: each resource is routed, the list of definitions is not. */
function gateway(counted: string[] = []) {
  server.use(
    http.get("*/api/v1/resources", () => fail(404, "ROUTE_NOT_FOUND")),
    http.get("*/api/v1/resources/organizations", () => ok(page(organizations))),
    http.get("*/api/v1/resources/users", ({ request }) => {
      counted.push(new URL(request.url).search);
      return ok({
        ...page([]),
        facets: { organizationId: [{ value: "B010", count: 3 }] },
      });
    }),
  );
}
const mount = (user = sysadmin) =>
  renderWithApp(
    <Routes>
      <Route path="/platform/:resource?" element={<ResourcePage />} />
    </Routes>,
    { user, path: "/platform/organizations" },
  );
/** The test window is narrow, so each organization is a card of "label value" lines. */
const card = (name: string) =>
  screen
    .getAllByTestId("mobile-card")
    .find((element) => element.textContent?.includes(name))!;

describe("platform: organizations", () => {
  it("builds the columns from the shared contract when the gateway has no definitions route", async () => {
    gateway();
    mount();
    expect(await screen.findByText("contact@novaan.vn")).toBeInTheDocument();
    const nova = card("Nova An");
    for (const text of [
      "Mã",
      "Loại tổ chức",
      "Bên mua",
      "Email",
      "Mã số thuế",
      "0101234567",
    ])
      expect(nova).toHaveTextContent(text);
    const tabs = screen.getAllByRole("tab").map((tab) => tab.textContent);
    expect(tabs).toEqual(["Tổ chức", "Người dùng", "Cấu hình"]);
  });

  it("counts the accounts of every organization with one facet request", async () => {
    const counted: string[] = [];
    gateway(counted);
    mount();
    await waitFor(() =>
      expect(card("Nova An")).toHaveTextContent(/Tài khoản\s*3/),
    );
    // An organization without accounts is a real zero for someone who reads every account.
    expect(card("Phú Minh")).toHaveTextContent(/Tài khoản\s*0/);
    expect(counted).toContain("?limit=1&facets=organizationId");
  });

  it("shows no number for organizations whose accounts the caller cannot read", async () => {
    gateway();
    const companyAdmin = testUser({
      id: "u-admin",
      role: "ORG_ADMIN",
      organizationId: "B010",
      permissions: ["organizations:read", "users:read"],
    });
    const { client } = mount(companyAdmin);
    client.setQueryData(permissionMatrixKey(companyAdmin.id), {
      version: 0,
      roles: ["ORG_ADMIN"],
      maxScope: { ORG_ADMIN: "org" },
      modules: [
        {
          key: "administration",
          permissions: [
            { key: "organizations:read", grants: { ORG_ADMIN: "org" } },
            { key: "users:read", grants: { ORG_ADMIN: "org" } },
          ],
        },
      ],
    });
    await waitFor(() =>
      expect(card("Nova An")).toHaveTextContent(/Tài khoản\s*3/),
    );
    expect(card("Phú Minh")).toHaveTextContent(/Tài khoản\s*—/);
  });

  it("leaves the account column out without users:read and asks nothing about accounts", async () => {
    const counted: string[] = [];
    gateway(counted);
    mount(
      testUser({
        role: "CONTRACT_OWNER",
        permissions: ["organizations:read"],
      }),
    );
    expect(await screen.findByText("contact@novaan.vn")).toBeInTheDocument();
    expect(card("Nova An")).not.toHaveTextContent("Tài khoản");
    expect(counted).toHaveLength(0);
  });

  it("says so when the definitions fail for any other reason", async () => {
    gateway();
    server.use(
      http.get("*/api/v1/resources", () => fail(503, "UPSTREAM_UNAVAILABLE")),
    );
    mount();
    expect(
      await screen.findByText(/Không tải được mô tả cột/),
    ).toBeInTheDocument();
  });

  it("takes the API's definitions, keeping only the resources the gateway routes", async () => {
    const served = ["organizations", "contract-drafts", "users", "audit"].map(
      (name) => ({ name, fields: [] }),
    );
    server.use(http.get("*/api/v1/resources", () => ok(served)));
    await expect(loadDefinitions()).resolves.toEqual([served[0], served[2]]);
  });
});

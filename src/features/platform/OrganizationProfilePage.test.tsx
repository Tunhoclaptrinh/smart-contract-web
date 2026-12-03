import { beforeEach, describe, expect, it } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithApp, testUser } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";
import { navFor, routeAllowed } from "@/shared/layout/navConfig";
import i18n from "@/i18n";
import OrganizationProfilePage from "./OrganizationProfilePage";

const organization = {
  id: "B010",
  name: "Tổ chức minh hoạ",
  kind: "BUYER",
  updatedAt: "2026-12-03T01:00:00Z",
};
const user = (permissions = ["organizations:read"]) =>
  testUser({ permissions });
beforeEach(async () => {
  await i18n.changeLanguage("vi");
});

function api(profile = organization) {
  server.use(
    http.get("*/api/v1/resources/organizations/:id", ({ params }) => {
      expect(params.id).toBe("B010");
      return ok(profile);
    }),
  );
}

describe("organization profile", () => {
  it("registers the organization read grant for both route and menu", () => {
    expect(routeAllowed("/platform/organization-profile", [])).toBe(false);
    expect(
      routeAllowed("/platform/organization-profile", ["organizations:read"]),
    ).toBe(true);
    const items = navFor("CONTRACT_OWNER", ["organizations:read"]).flatMap(
      (s) => s.items.flatMap((item) => item.children ?? []),
    );
    expect(
      items.some((item) => item.to === "/platform/organization-profile"),
    ).toBe(true);
  });
  it("reads only the session organization and renders the supported fields", async () => {
    api();
    let accountRequests = 0;
    server.use(
      http.get("*/api/v1/resources/users", () => {
        accountRequests++;
        return ok({});
      }),
    );
    renderWithApp(<OrganizationProfilePage />, {
      user: user(),
      path: "/platform/organization-profile?organizationId=OTHER",
    });
    expect(await screen.findByText("Tổ chức minh hoạ")).toBeInTheDocument();
    expect(screen.getByText("Bên mua")).toBeInTheDocument();
    expect(screen.getByText(/03\/12\/2026/)).toBeInTheDocument();
    expect(screen.queryByText("Trạng thái")).not.toBeInTheDocument();
    expect(
      screen.queryByText("Tài khoản", { exact: true }),
    ).not.toBeInTheDocument();
    expect(accountRequests).toBe(0);
  });
  it("shows the scoped identity facet count only with users:read", async () => {
    api();
    server.use(
      http.get("*/api/v1/resources/users", ({ request }) => {
        expect(new URL(request.url).searchParams.get("facets")).toBe(
          "organizationId",
        );
        return ok({
          facets: {
            organizationId: [
              { value: "B010", count: 7 },
              { value: "OTHER", count: 99 },
            ],
          },
        });
      }),
    );
    renderWithApp(<OrganizationProfilePage />, {
      user: user(["organizations:read", "users:read"]),
    });
    expect(await screen.findByText("7", { exact: true })).toBeInTheDocument();
    expect(screen.queryByText("99", { exact: true })).not.toBeInTheDocument();
  });
  it("shows the stored contact fields and links the account count to the user list", async () => {
    api({
      ...organization,
      code: "B010",
      email: "contact@novaan.vn",
    } as typeof organization);
    server.use(
      http.get("*/api/v1/resources/users", () =>
        ok({ facets: { organizationId: [{ value: "B010", count: 4 }] } }),
      ),
    );
    renderWithApp(<OrganizationProfilePage />, {
      user: user(["organizations:read", "users:read"]),
    });
    expect(await screen.findByText("contact@novaan.vn")).toBeInTheDocument();
    expect(screen.getByText("Mã")).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "4" })).toHaveAttribute(
      "href",
      "/platform/users",
    );
    expect(screen.queryByText("Mã số thuế")).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Quản trị hệ thống" }),
    ).toHaveAttribute("href", "/platform/organizations");
  });
  it("does not invent fields or counts when identity omits them", async () => {
    api({ id: "B010", name: "Tổ chức minh hoạ" } as typeof organization);
    server.use(http.get("*/api/v1/resources/users", () => ok({ items: [] })));
    renderWithApp(<OrganizationProfilePage />, {
      user: user(["organizations:read", "users:read"]),
    });
    expect(await screen.findByText("Tổ chức minh hoạ")).toBeInTheDocument();
    for (const label of ["Loại", "Cập nhật", "Tài khoản"])
      expect(
        screen.queryByText(label, { exact: true }),
      ).not.toBeInTheDocument();
  });
  it("blocks before any organization fetch when the route grant is absent", async () => {
    let requests = 0;
    server.use(
      http.get("*/api/v1/resources/organizations/:id", () => {
        requests++;
        return ok(organization);
      }),
    );
    renderWithApp(<OrganizationProfilePage />, { user: user([]) });
    expect(await screen.findByTestId("forbidden")).toBeInTheDocument();
    expect(requests).toBe(0);
  });
  it("shows the forbidden state when identity refuses access", async () => {
    server.use(
      http.get("*/api/v1/resources/organizations/:id", () =>
        fail(403, "PERMISSION_DENIED"),
      ),
    );
    renderWithApp(<OrganizationProfilePage />, { user: user() });
    expect(await screen.findByTestId("forbidden")).toBeInTheDocument();
  });
  it("retries a temporary failure using the same session organization", async () => {
    let calls = 0;
    server.use(
      http.get("*/api/v1/resources/organizations/:id", () =>
        ++calls === 1 ? fail(503, "UPSTREAM_UNAVAILABLE") : ok(organization),
      ),
    );
    renderWithApp(<OrganizationProfilePage />, { user: user() });
    await userEvent
      .setup()
      .click(await screen.findByRole("button", { name: "Thử lại" }));
    expect(await screen.findByText("Tổ chức minh hoạ")).toBeInTheDocument();
    expect(calls).toBe(2);
  });
  it("renders not found rather than data belonging to another organization", async () => {
    api({ ...organization, id: "OTHER" });
    // This handler deliberately simulates a broken upstream; the page still refuses its data.
    server.use(
      http.get("*/api/v1/resources/organizations/:id", () =>
        ok({ ...organization, id: "OTHER" }),
      ),
    );
    renderWithApp(<OrganizationProfilePage />, { user: user() });
    await waitFor(() =>
      expect(
        screen.getByText(i18n.t("common:common.notFound")),
      ).toBeInTheDocument(),
    );
    expect(screen.queryByText("Tổ chức minh hoạ")).not.toBeInTheDocument();
  });
  it("translates the profile fields in English", async () => {
    await i18n.changeLanguage("en");
    api();
    renderWithApp(<OrganizationProfilePage />, { user: user() });
    expect(await screen.findByText("Buyer")).toBeInTheDocument();
    expect(screen.getByText("Organization profile")).toBeInTheDocument();
  });
});

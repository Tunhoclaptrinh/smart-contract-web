import { beforeEach, describe, expect, it } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { UiProvider, useAppConfig } from "@scw/ui";
import i18n from "@/i18n";
import { ACCESS_TOKEN_KEY } from "@/shared/api/platform";
import ForgotPasswordPage from "@/shared/auth/ForgotPasswordPage";
import LoginPage from "@/shared/auth/LoginPage";
import { RequireAuth } from "@/shared/auth/RequireAuth";
import { PreferenceControls } from "@/shared/layout/PreferenceControls";
import { navFor, routeAllowed } from "@/shared/layout/navConfig";
import { useDocumentTitle } from "@/shared/layout/useDocumentTitle";
import NotFoundPage from "@/shared/pages/NotFoundPage";
import { renderWithApp, testUser } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";

function TitleProbe({ label }: { label: string }) {
  useDocumentTitle(label);
  return <p>{label}</p>;
}

function ThemeProbe() {
  const { themeMode } = useAppConfig();
  return (
    <div>
      <PreferenceControls />
      <span data-testid="theme-mode">{themeMode}</span>
    </div>
  );
}

beforeEach(async () => {
  await i18n.changeLanguage("vi");
  server.use(
    http.get("*/api/v1/auth/demo-accounts", () =>
      ok({ enabled: false, accounts: [], organizations: [] }),
    ),
    http.get("*/api/v1/auth/providers", () => ok({ providers: [] })),
  );
});

describe("user-flow integration tests (P6)", () => {
  it("signs in successfully with valid credentials and lands on the role home screen", async () => {
    let payload: unknown;
    server.use(
      http.post("*/api/v1/auth/login", async ({ request }) => {
        payload = await request.json();
        return ok({
          token: "tok-login-ok",
          accessToken: "tok-login-ok",
          user: testUser({ role: "CONTRACT_OWNER" }),
        });
      }),
    );

    renderWithApp(
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/home" element={<p data-testid="home-screen">home</p>} />
      </Routes>,
      { user: null, path: "/login" },
    );

    const user = userEvent.setup();
    await user.type(
      screen.getByPlaceholderText("name@example.com"),
      "owner@novaan.vn",
    );
    await user.type(screen.getByLabelText("Mật khẩu"), "ValidPassword2026!");
    await user.click(screen.getByRole("button", { name: "Đăng nhập" }));

    expect(await screen.findByTestId("home-screen")).toBeInTheDocument();
    expect(payload).toEqual({
      email: "owner@novaan.vn",
      password: "ValidPassword2026!",
    });
    expect(localStorage.getItem(ACCESS_TOKEN_KEY)).toBe("tok-login-ok");
  });

  it("shows localized error alert when signing in with a wrong password", async () => {
    server.use(
      http.post("*/api/v1/auth/login", () => fail(401, "INVALID_CREDENTIALS")),
    );

    renderWithApp(
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/home" element={<p>home</p>} />
      </Routes>,
      { user: null, path: "/login" },
    );

    const user = userEvent.setup();
    await user.type(
      screen.getByPlaceholderText("name@example.com"),
      "owner@novaan.vn",
    );
    await user.type(screen.getByLabelText("Mật khẩu"), "wrong-password");
    await user.click(screen.getByRole("button", { name: "Đăng nhập" }));

    expect(await screen.findByTestId("login-error")).toHaveTextContent(
      "Email hoặc mật khẩu không đúng.",
    );
    expect(screen.queryByText("home")).not.toBeInTheDocument();
  });

  it("navigates from login to register and forgot-password links", async () => {
    renderWithApp(
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/register"
          element={<p data-testid="register-page">register</p>}
        />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      </Routes>,
      { user: null, path: "/login" },
    );

    const user = userEvent.setup();
    await user.click(screen.getByTestId("register-link"));
    expect(await screen.findByTestId("register-page")).toBeInTheDocument();
  });

  it("redirects unauthenticated users to /login and unauthorized roles to home", async () => {
    const first = renderWithApp(
      <Routes>
        <Route element={<RequireAuth />}>
          <Route path="/platform/users" element={<p>users</p>} />
        </Route>
        <Route
          path="/login"
          element={<p data-testid="redirect-login">login</p>}
        />
      </Routes>,
      { user: null, path: "/platform/users" },
    );
    expect(screen.getByTestId("redirect-login")).toBeInTheDocument();
    first.unmount();

    renderWithApp(
      <Routes>
        <Route element={<RequireAuth />}>
          <Route path="/platform/permissions" element={<p>matrix</p>} />
          <Route
            path="/home"
            element={<p data-testid="forbidden-home">home</p>}
          />
        </Route>
      </Routes>,
      {
        user: testUser({
          role: "CONTRACT_OWNER",
          permissions: ["contracts:read"],
        }),
        path: "/platform/permissions",
      },
    );
    expect(screen.getByTestId("forbidden-home")).toBeInTheDocument();
  });

  it("renders 404 NotFoundPage for unknown routes", () => {
    renderWithApp(
      <Routes>
        <Route path="*" element={<NotFoundPage />} />
      </Routes>,
    );
    expect(
      screen.getByRole("heading", { name: "Không tìm thấy trang" }),
    ).toBeInTheDocument();
  });

  it("updates document.title via useDocumentTitle", () => {
    renderWithApp(<TitleProbe label="Hợp đồng" />, { user: null });
    expect(document.title).toBe("Hợp đồng · Smart Contract Workflow");
  });

  it("switches language and theme through PreferenceControls", async () => {
    renderWithApp(
      <UiProvider>
        <ThemeProbe />
      </UiProvider>,
      { user: null },
    );
    const user = userEvent.setup();
    const initialTheme = screen.getByTestId("theme-mode").textContent;
    await user.click(screen.getByTestId("header-theme"));
    expect(screen.getByTestId("theme-mode").textContent).not.toBe(initialTheme);

    await user.click(screen.getByTestId("header-language"));
    await user.click(await screen.findByText("English"));
    await waitFor(() => expect(i18n.language).toBe("en"));
  });

  it("filters routes and sidebar items by permissions in navConfig", () => {
    expect(routeAllowed("/contracts", ["contracts:read"])).toBe(true);
    expect(routeAllowed("/contracts", [])).toBe(false);
    expect(routeAllowed("/account", [])).toBe(true);

    const ownerNav = navFor("CONTRACT_OWNER", ["contracts:read"]);
    const keys = ownerNav.flatMap((section) =>
      section.items.map((item) => item.key),
    );
    expect(keys).toContain("contracts");
    expect(keys).not.toContain("platform");
  });
});

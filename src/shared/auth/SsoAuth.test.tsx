import { describe, expect, it, vi } from "vitest";
import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { renderWithApp, testUser } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";
import {
  getOAuthStartUrl,
  sanitizeReturnTo,
  startOAuth,
} from "../api/auth.api";
import { ACCESS_TOKEN_KEY, platform } from "../api/platform";
import AccountPage from "./AccountPage";
import LoginPage from "./LoginPage";
import OAuthCallbackPage from "./OAuthCallbackPage";
import { OAuthProviderButtons } from "./OAuthProviderButtons";
import RegisterPage from "./RegisterPage";
import { AUTH_BROADCAST_CHANNEL, useSession } from "./session";

function SessionProbe() {
  const { user, signOut } = useSession();
  return (
    <div>
      <span data-testid="probe-user">{user ? user.email : "anonymous"}</span>
      <button type="button" data-testid="probe-signout" onClick={signOut}>
        signout
      </button>
    </div>
  );
}

describe("OAuth provider buttons", () => {
  it("shows skeleton while providers load and renders only API-enabled providers on LoginPage", async () => {
    let resolveProviders!: () => void;
    const gate = new Promise<void>((resolve) => {
      resolveProviders = resolve;
    });
    server.use(
      http.get("*/api/v1/auth/demo-accounts", () =>
        ok({ enabled: false, accounts: [], organizations: [] }),
      ),
      http.get("*/api/v1/auth/providers", async () => {
        await gate;
        return ok({ providers: ["github"] });
      }),
    );

    renderWithApp(<LoginPage />, { user: null, path: "/login" });
    expect(screen.getByTestId("oauth-providers-skeleton")).toBeInTheDocument();

    resolveProviders();

    const githubBtn = await screen.findByTestId("sso-btn-github");
    expect(githubBtn).toHaveAccessibleName("Tiếp tục với GitHub");
    expect(screen.queryByTestId("sso-btn-google")).not.toBeInTheDocument();
  });

  it("renders both enabled providers on RegisterPage", async () => {
    server.use(
      http.get("*/api/v1/auth/providers", () =>
        ok({ providers: ["github", "google"] }),
      ),
    );

    renderWithApp(<RegisterPage />, { user: null, path: "/register" });

    expect(await screen.findByTestId("sso-btn-github")).toHaveAccessibleName(
      "Tiếp tục với GitHub",
    );
    expect(screen.getByTestId("sso-btn-google")).toHaveAccessibleName(
      "Tiếp tục với Google",
    );
  });

  it("hides SSO buttons without breaking LoginPage when /auth/providers fails", async () => {
    server.use(
      http.get("*/api/v1/auth/demo-accounts", () =>
        ok({ enabled: false, accounts: [], organizations: [] }),
      ),
      http.get("*/api/v1/auth/providers", () =>
        fail(503, "SERVICE_UNAVAILABLE"),
      ),
    );

    renderWithApp(<LoginPage />, { user: null, path: "/login" });

    await waitFor(() =>
      expect(
        screen.queryByTestId("oauth-providers-skeleton"),
      ).not.toBeInTheDocument(),
    );
    expect(screen.queryByTestId("oauth-providers")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Đăng nhập" }),
    ).toBeInTheDocument();
  });

  it("starts OAuth authorization flow with a sanitized returnTo URL", async () => {
    const redirectSpy = vi.fn();
    server.use(
      http.get("*/api/v1/auth/providers", () => ok({ providers: ["google"] })),
    );

    renderWithApp(
      <OAuthProviderButtons
        returnTo="/contracts/c-1"
        onStart={(provider, returnTo) =>
          startOAuth(provider, returnTo, redirectSpy)
        }
      />,
      { user: null },
    );

    const user = userEvent.setup();
    await user.click(await screen.findByTestId("sso-btn-google"));
    expect(redirectSpy).toHaveBeenCalledWith(
      "/api/v1/auth/oauth/google/start?returnTo=%2Fcontracts%2Fc-1",
    );
    expect(getOAuthStartUrl("github", "//evil.com")).toBe(
      "/api/v1/auth/oauth/github/start?returnTo=%2F",
    );
  });
});

describe("OAuth callback and returnTo validation", () => {
  it("exchanges a one-time code, strips it via history.replaceState, hydrates Redux, and navigates to returnTo", async () => {
    window.history.replaceState(
      null,
      "",
      "/auth/callback?code=once-123&returnTo=/platform/users",
    );
    const replaceSpy = vi.spyOn(window.history, "replaceState");

    let sentBody: unknown;
    server.use(
      http.post("*/api/v1/auth/oauth/exchange", async ({ request }) => {
        sentBody = await request.json();
        return ok({
          token: "sso-access-1",
          accessToken: "sso-access-1",
          user: testUser({
            id: "u-sso",
            email: "sso@novaan.vn",
            permissions: ["users:read"],
          }),
        });
      }),
    );

    const { store } = renderWithApp(
      <Routes>
        <Route path="/auth/callback" element={<OAuthCallbackPage />} />
        <Route path="/platform/users" element={<p>users page</p>} />
      </Routes>,
      {
        user: null,
        path: "/auth/callback?code=once-123&returnTo=/platform/users",
      },
    );

    expect(await screen.findByText("users page")).toBeInTheDocument();
    expect(sentBody).toEqual({ code: "once-123" });
    expect(replaceSpy).toHaveBeenCalledWith(null, "", "/auth/callback");
    expect(window.location.search).toBe("");
    expect(localStorage.getItem(ACCESS_TOKEN_KEY)).toBe("sso-access-1");
    expect(store.getState().session.status).toBe("succeeded");
    expect(store.getState().session.user?.email).toBe("sso@novaan.vn");
    replaceSpy.mockRestore();
  });

  it("supports fragment access tokens, strips the hash, and hydrates via /auth/me", async () => {
    window.history.replaceState(
      null,
      "",
      "/auth/callback?returnTo=/home#access_token=frag-token",
    );
    server.use(
      http.get("*/api/v1/auth/me", ({ request }) => {
        if (request.headers.get("authorization") === "Bearer frag-token") {
          return ok(testUser({ id: "u-frag", email: "frag@novaan.vn" }));
        }
        return fail(401, "INVALID_SESSION");
      }),
    );

    renderWithApp(
      <Routes>
        <Route path="/auth/callback" element={<OAuthCallbackPage />} />
        <Route path="/home" element={<p>home screen</p>} />
      </Routes>,
      {
        user: null,
        path: "/auth/callback?returnTo=/home#access_token=frag-token",
      },
    );

    expect(await screen.findByText("home screen")).toBeInTheDocument();
    expect(window.location.hash).toBe("");
    expect(localStorage.getItem(ACCESS_TOKEN_KEY)).toBe("frag-token");
  });

  it.each([
    ["PROVIDER_DISABLED", "chưa được bật"],
    ["OAUTH_EMAIL_UNVERIFIED", "chưa được xác minh"],
    ["INVALID_OAUTH_STATE", "hết hạn hoặc không hợp lệ"],
  ])(
    "shows i18n error message for callback error %s",
    async (code, expected) => {
      server.use(
        http.post("*/api/v1/auth/oauth/exchange", () => fail(400, code)),
      );

      const { store } = renderWithApp(
        <Routes>
          <Route path="/auth/callback" element={<OAuthCallbackPage />} />
        </Routes>,
        { user: null, path: "/auth/callback?code=err-code" },
      );

      expect(await screen.findByTestId("auth-error")).toHaveTextContent(
        expected,
      );
      expect(store.getState().session.status).toBe("failed");
      expect(store.getState().session.error).toBe(code);
      expect(screen.getByTestId("oauth-back-login")).toBeInTheDocument();
    },
  );

  it("rejects malicious returnTo targets and falls back to '/'", async () => {
    for (const bad of [
      "https://evil.com/steal",
      "//evil.com/phish",
      "/\\evil.com",
      "/%2f/evil.com",
      "javascript:alert(1)",
    ]) {
      expect(sanitizeReturnTo(bad)).toBe("/");
    }

    server.use(
      http.post("*/api/v1/auth/oauth/exchange", () =>
        ok({
          token: "safe-tok",
          accessToken: "safe-tok",
          user: testUser({ id: "u-safe" }),
        }),
      ),
    );

    renderWithApp(
      <Routes>
        <Route path="/auth/callback" element={<OAuthCallbackPage />} />
        <Route path="/" element={<p>safe root</p>} />
      </Routes>,
      { user: null, path: "/auth/callback?code=c1&returnTo=//evil.com" },
    );

    expect(await screen.findByText("safe root")).toBeInTheDocument();
  });
});

describe("session refresh coalescing and cross-tab logout sync", () => {
  it("refreshes only once across concurrent 401 requests on the shared platform client", async () => {
    let currentToken = "expired-access";
    localStorage.setItem(ACCESS_TOKEN_KEY, currentToken);
    let refreshCalls = 0;

    server.use(
      http.get("*/api/v1/auth/me", ({ request }) => {
        if (request.headers.get("authorization") === "Bearer fresh-access") {
          return ok(testUser({ id: "u-1" }));
        }
        return fail(401, "INVALID_SESSION");
      }),
      http.post("*/api/v1/auth/refresh", async () => {
        refreshCalls += 1;
        await new Promise((r) => setTimeout(r, 15));
        currentToken = "fresh-access";
        return ok({ token: currentToken, accessToken: currentToken });
      }),
    );

    const results = await Promise.all([
      platform.get("/auth/me"),
      platform.get("/auth/me"),
      platform.get("/auth/me"),
    ]);

    expect(refreshCalls).toBe(1);
    expect(results).toHaveLength(3);
  });

  it("signs out active tabs via storage event and BroadcastChannel", async () => {
    server.use(http.post("*/api/v1/auth/logout", () => ok({ ok: true })));

    const tab1 = renderWithApp(<SessionProbe />, { user: testUser() });
    expect(screen.getByTestId("probe-user")).toHaveTextContent(
      "owner@novaan.vn",
    );

    act(() => {
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: ACCESS_TOKEN_KEY,
          newValue: null,
        }),
      );
    });
    expect(screen.getByTestId("probe-user")).toHaveTextContent("anonymous");
    expect(tab1.store.getState().session.user).toBeNull();
    tab1.unmount();

    const received: unknown[] = [];
    const peerChannel = new BroadcastChannel(AUTH_BROADCAST_CHANNEL);
    peerChannel.onmessage = (event) => received.push(event.data);

    const tab2 = renderWithApp(<SessionProbe />, { user: testUser() });
    expect(screen.getByTestId("probe-user")).toHaveTextContent(
      "owner@novaan.vn",
    );

    const user = userEvent.setup();
    await user.click(screen.getByTestId("probe-signout"));
    expect(screen.getByTestId("probe-user")).toHaveTextContent("anonymous");
    expect(tab2.store.getState().session.user).toBeNull();

    await waitFor(() => expect(received).toContainEqual({ type: "logout" }));
    peerChannel.close();
  });
});

describe("AccountPage linked providers", () => {
  it("displays session details, links a provider, and unlinks another after modal confirmation", async () => {
    const redirectSpy = vi.fn();
    let linked = true;
    server.use(
      http.get("*/api/v1/auth/providers", () =>
        ok({ providers: ["github", "google"] }),
      ),
      http.get("*/api/v1/auth/oauth/links", () =>
        ok({
          hasPassword: true,
          links: linked
            ? [
                {
                  provider: "github",
                  email: "gh@novaan.vn",
                  displayName: "GitHub User",
                  linkedAt: "2026-12-01T00:00:00Z",
                },
              ]
            : [],
        }),
      ),
      http.post("*/api/v1/auth/oauth/link/google", () =>
        ok({
          authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth?state=s1",
          state: "s1",
        }),
      ),
      http.delete("*/api/v1/auth/oauth/link/github", () => {
        linked = false;
        return ok({ unlinked: true, provider: "github" });
      }),
    );

    renderWithApp(<AccountPage onRedirect={redirectSpy} />);

    expect(await screen.findByTestId("account-session-card")).toHaveTextContent(
      "owner@novaan.vn",
    );
    expect(await screen.findByText("gh@novaan.vn")).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByTestId("link-google"));
    await waitFor(() =>
      expect(redirectSpy).toHaveBeenCalledWith(
        "https://accounts.google.com/o/oauth2/v2/auth?state=s1",
      ),
    );

    await user.click(screen.getByTestId("unlink-github"));
    const confirmBtn = await screen.findByTestId("confirm-unlink");
    await user.click(confirmBtn);

    await waitFor(() =>
      expect(screen.queryByText("gh@novaan.vn")).not.toBeInTheDocument(),
    );
  });

  it("rejects missing OAuth parameters with INVALID_OAUTH_STATE", async () => {
    renderWithApp(
      <Routes>
        <Route path="/auth/callback" element={<OAuthCallbackPage />} />
      </Routes>,
      { user: null, path: "/auth/callback" },
    );

    expect(await screen.findByTestId("auth-error")).toHaveTextContent(
      "hết hạn hoặc không hợp lệ",
    );
  });

  it("handles linked callback by navigating to AccountPage and showing confirmation", async () => {
    server.use(
      http.get("*/api/v1/auth/providers", () => ok({ providers: ["github"] })),
      http.get("*/api/v1/auth/oauth/links", () =>
        ok({
          hasPassword: true,
          links: [
            {
              provider: "github",
              email: "linked@novaan.vn",
              displayName: "Linked GH",
              linkedAt: "2026-12-01T00:00:00Z",
            },
          ],
        }),
      ),
    );

    renderWithApp(
      <Routes>
        <Route path="/auth/callback" element={<OAuthCallbackPage />} />
        <Route path="/account" element={<AccountPage />} />
      </Routes>,
      { path: "/auth/callback?linked=github&returnTo=/account" },
    );

    expect(await screen.findByTestId("oauth-linked-alert")).toHaveTextContent(
      "GitHub",
    );
  });

  it("blocks unlinking the last OAuth provider when the account has no password", async () => {
    server.use(
      http.get("*/api/v1/auth/providers", () => ok({ providers: ["github"] })),
      http.get("*/api/v1/auth/oauth/links", () =>
        ok({
          hasPassword: false,
          links: [
            {
              provider: "github",
              email: "only-gh@novaan.vn",
              displayName: "Only GitHub",
              linkedAt: "2026-12-01T00:00:00Z",
            },
          ],
        }),
      ),
    );

    renderWithApp(<AccountPage />);

    expect(await screen.findByTestId("last-auth-guard")).toBeInTheDocument();
    expect(screen.getByTestId("unlink-github")).toBeDisabled();
  });
});

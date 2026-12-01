import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@scw/api-client";
import type { User } from "../api/types";
import {
  completeOAuthLogin,
  refreshSessionThunk,
  restoreSession,
  selectIsAuthenticated,
  selectSessionError,
  selectSessionRestoring,
  selectSessionStatus,
  selectSessionUser,
  signInWithPassword,
  signOutSession,
  signedIn,
  signedOut,
} from "./sessionSlice";
import { createAppStore } from "./store";

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  signIn: vi.fn(),
  signInDemo: vi.fn(),
  signUp: vi.fn(),
  exchangeOAuthCode: vi.fn(),
  adoptTokenSession: vi.fn(),
  refreshSession: vi.fn(),
  logoutRequest: vi.fn(),
}));
vi.mock("../api/auth.api", () => mocks);

const user = {
  id: "u-owner",
  email: "owner@novaan.vn",
  displayName: "Nguyễn Văn An",
  role: "CONTRACT_OWNER",
  organizationId: "B010",
  roleChipOrganization: "Nova An Business JSC",
  partyId: "B010",
  title: "Giám đốc dự án",
  permissions: ["organizations:read"],
} as User;

describe("session slice", () => {
  it("signs in and out and exposes typed selectors", () => {
    const store = createAppStore();
    expect(selectIsAuthenticated(store.getState())).toBe(false);
    expect(selectSessionStatus(store.getState())).toBe("idle");

    store.dispatch(signedIn(user));
    expect(store.getState().session).toEqual({
      user,
      restoring: false,
      status: "succeeded",
      error: null,
    });
    expect(selectSessionUser(store.getState())).toEqual(user);
    expect(selectIsAuthenticated(store.getState())).toBe(true);

    store.dispatch(signedOut());
    expect(selectSessionUser(store.getState())).toBeNull();
    expect(selectSessionStatus(store.getState())).toBe("idle");
    expect(selectIsAuthenticated(store.getState())).toBe(false);
  });

  it("starts restoring when a session is stored and ends with the API's answer", async () => {
    const store = createAppStore({ restoring: true });
    expect(selectSessionRestoring(store.getState())).toBe(true);
    mocks.getUser.mockResolvedValueOnce(user);
    await store.dispatch(restoreSession("u-owner"));
    expect(store.getState().session).toEqual({
      user,
      restoring: false,
      status: "succeeded",
      error: null,
    });
  });

  it("ends signed out when the stored token is no longer valid", async () => {
    const store = createAppStore({ restoring: true });
    mocks.getUser.mockResolvedValueOnce(null);
    await store.dispatch(restoreSession("u-owner"));
    expect(store.getState().session).toEqual({
      user: null,
      restoring: false,
      status: "idle",
      error: null,
    });
    mocks.getUser.mockRejectedValueOnce(new Error("offline"));
    await store.dispatch(restoreSession("u-owner"));
    expect(selectSessionRestoring(store.getState())).toBe(false);
  });

  it("tracks loading/succeeded/failed states consistently across password, SSO, refresh, and logout thunks", async () => {
    const store = createAppStore();
    mocks.signIn.mockResolvedValueOnce(user);
    await store.dispatch(
      signInWithPassword({ email: user.email, password: "secret" }),
    );
    expect(selectSessionUser(store.getState())).toEqual(user);
    expect(selectSessionStatus(store.getState())).toBe("succeeded");

    mocks.exchangeOAuthCode.mockRejectedValueOnce(
      new ApiError(422, "OAUTH_EMAIL_UNVERIFIED", "unverified"),
    );
    await store.dispatch(completeOAuthLogin({ code: "bad-code" }));
    expect(selectSessionStatus(store.getState())).toBe("failed");
    expect(selectSessionError(store.getState())).toBe("OAUTH_EMAIL_UNVERIFIED");

    mocks.refreshSession.mockResolvedValueOnce(user);
    await store.dispatch(refreshSessionThunk());
    expect(selectSessionStatus(store.getState())).toBe("succeeded");
    expect(selectSessionError(store.getState())).toBeNull();

    mocks.logoutRequest.mockResolvedValueOnce(undefined);
    await store.dispatch(signOutSession());
    expect(selectSessionUser(store.getState())).toBeNull();
    expect(selectSessionStatus(store.getState())).toBe("idle");
  });
});

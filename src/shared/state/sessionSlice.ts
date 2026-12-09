import {
  createAsyncThunk,
  createSlice,
  isAnyOf,
  type PayloadAction,
} from "@reduxjs/toolkit";
import { ApiError } from "@scw/api-client";
import {
  adoptTokenSession,
  exchangeOAuthCode,
  getUser,
  logoutRequest,
  refreshSession,
  signIn,
  signInDemo,
  signUp,
  type SignUpInput,
} from "../api/auth.api";
import type { User } from "../api/types";

export type SessionStatus = "idle" | "loading" | "succeeded" | "failed";

/**
 * Authentication is app-wide client state: thunks make restore/login/logout transitions explicit.
 * Server resources stay in TanStack Query so API cache invalidation has one owner.
 */
export interface SessionState {
  user: User | null;
  /** True while a stored session is being restored on first load. */
  restoring: boolean;
  /** Lifecycle status for authentication requests (password, SSO, refresh, logout). */
  status: SessionStatus;
  /** Business error code when `status === "failed"`. */
  error: string | null;
}

export interface SessionRootState {
  session: SessionState;
}

export const initialSessionState = (restoring: boolean): SessionState => ({
  user: null,
  restoring,
  status: "idle",
  error: null,
});

function extractErrorCode(error: { code?: string; message?: string }): string {
  return typeof error.code === "string" && error.code ? error.code : "UNKNOWN";
}

function applyAuthenticatedSession(state: SessionState, user: User): void {
  state.user = user;
  state.restoring = false;
  state.status = "succeeded";
  state.error = null;
}

function applyClearedSession(
  state: SessionState,
  status: SessionStatus = "idle",
  error: string | null = null,
): void {
  state.user = null;
  state.restoring = false;
  state.status = status;
  state.error = error;
}

/** Asks the API who the stored token belongs to; null when it is no longer valid. */
export const restoreSession = createAsyncThunk(
  "session/restore",
  (userId: string) => getUser(userId),
);

export const signInWithPassword = createAsyncThunk(
  "session/signInWithPassword",
  ({ email, password }: { email: string; password: string }) =>
    signIn(email, password),
);

export const signInWithDemo = createAsyncThunk(
  "session/signInWithDemo",
  (email: string) => signInDemo(email),
);

export const signUpOrganization = createAsyncThunk(
  "session/signUpOrganization",
  (input: SignUpInput) => signUp(input),
);

export interface OAuthCallbackInput {
  code?: string | null;
  accessToken?: string | null;
}

export const completeOAuthLogin = createAsyncThunk(
  "session/completeOAuthLogin",
  async ({ code, accessToken }: OAuthCallbackInput) => {
    if (code) return exchangeOAuthCode(code);
    if (accessToken) return adoptTokenSession(accessToken);
    throw new ApiError(
      400,
      "INVALID_OAUTH_STATE",
      "Missing OAuth callback credentials",
    );
  },
);

export const refreshSessionThunk = createAsyncThunk("session/refresh", () =>
  refreshSession(),
);

export const signOutSession = createAsyncThunk("session/signOut", () =>
  logoutRequest(),
);

const isAuthPending = isAnyOf(
  signInWithPassword.pending,
  signInWithDemo.pending,
  signUpOrganization.pending,
  completeOAuthLogin.pending,
);

const isAuthFulfilled = isAnyOf(
  signInWithPassword.fulfilled,
  signInWithDemo.fulfilled,
  signUpOrganization.fulfilled,
  completeOAuthLogin.fulfilled,
);

const isAuthRejected = isAnyOf(
  signInWithPassword.rejected,
  signInWithDemo.rejected,
  signUpOrganization.rejected,
  completeOAuthLogin.rejected,
);

export const sessionSlice = createSlice({
  name: "session",
  initialState: initialSessionState(false),
  reducers: {
    signedIn(state, action: PayloadAction<User>) {
      applyAuthenticatedSession(state, action.payload);
    },
    signedOut(state) {
      applyClearedSession(state);
    },
    sessionErrorReset(state) {
      state.status = state.user ? "succeeded" : "idle";
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(restoreSession.pending, (state) => {
        state.restoring = true;
      })
      .addCase(restoreSession.fulfilled, (state, action) => {
        if (action.payload) applyAuthenticatedSession(state, action.payload);
        else applyClearedSession(state);
      })
      .addCase(restoreSession.rejected, (state) => {
        applyClearedSession(state);
      })
      .addCase(refreshSessionThunk.pending, (state) => {
        state.status = "loading";
        state.error = null;
      })
      .addCase(refreshSessionThunk.fulfilled, (state, action) => {
        if (action.payload) applyAuthenticatedSession(state, action.payload);
        else applyClearedSession(state);
      })
      .addCase(refreshSessionThunk.rejected, (state, action) => {
        applyClearedSession(state, "failed", extractErrorCode(action.error));
      })
      .addCase(signOutSession.pending, (state) => {
        applyClearedSession(state);
      })
      .addCase(signOutSession.fulfilled, (state) => {
        applyClearedSession(state);
      })
      .addCase(signOutSession.rejected, (state) => {
        applyClearedSession(state);
      })
      .addMatcher(isAuthPending, (state) => {
        state.status = "loading";
        state.error = null;
      })
      .addMatcher(isAuthFulfilled, (state, action) => {
        applyAuthenticatedSession(state, action.payload);
      })
      .addMatcher(isAuthRejected, (state, action) => {
        state.restoring = false;
        state.status = "failed";
        state.error = extractErrorCode(action.error);
      });
  },
});

export const { signedIn, signedOut, sessionErrorReset } = sessionSlice.actions;

export const selectSession = (state: SessionRootState) => state.session;
export const selectSessionUser = (state: SessionRootState) =>
  state.session.user;
export const selectSessionRestoring = (state: SessionRootState) =>
  state.session.restoring;
export const selectSessionStatus = (state: SessionRootState) =>
  state.session.status;
export const selectSessionError = (state: SessionRootState) =>
  state.session.error;
export const selectIsAuthenticated = (state: SessionRootState) =>
  state.session.user !== null;

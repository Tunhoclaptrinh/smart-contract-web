import {
  permissionMatrixKey,
  getEffectiveMatrix,
  grantsFor,
} from "../api/permissions.api";
import { ACCESS_TOKEN_KEY } from "../api/platform";
import { WORKFLOW_KEYS } from "../api/domain";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  type ReactNode,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { SignUpInput } from "../api/auth.api";
import type { User } from "../api/types";
import { useAppDispatch, useAppSelector } from "../state/hooks";
import {
  completeOAuthLogin,
  refreshSessionThunk,
  restoreSession,
  selectSession,
  signInWithDemo,
  signInWithPassword,
  signOutSession,
  signUpOrganization,
  signedIn,
  signedOut,
  type OAuthCallbackInput,
  type SessionStatus,
} from "../state/sessionSlice";

const STORAGE_KEY = "scw.session.userId";
export const AUTH_BROADCAST_CHANNEL = "scw.auth";

interface SessionValue {
  user: User | null;
  /** True while a stored session is being restored on first load. */
  restoring: boolean;
  status: SessionStatus;
  error: string | null;
  signIn: (email: string, password: string) => Promise<User>;
  /** One-click sign-in with a sample account (only when the API allows demo sign-in). */
  signInDemo: (email: string) => Promise<User>;
  /** Signs up a company with its account administrator and signs in as that administrator. */
  signUp: (input: SignUpInput) => Promise<User>;
  /** Exchanges an OAuth callback code or fragment access token into a Redux session. */
  completeOAuth: (input: OAuthCallbackInput) => Promise<User>;
  /** Refreshes the access token cookie session and hydrates the active user. */
  refresh: () => Promise<User | null>;
  signOut: () => void;
  /** Starts the session of a user signed in some other way (invitation accepted, password changed). */
  adopt: (user: User) => User;
}

/** The actions; the state itself lives in the Redux store. */
type SessionActions = Pick<
  SessionValue,
  | "signIn"
  | "signInDemo"
  | "signUp"
  | "completeOAuth"
  | "refresh"
  | "signOut"
  | "adopt"
>;
const SessionContext = createContext<SessionActions | null>(null);

export function readStoredUserId(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredUserId(userId: string | null): void {
  try {
    if (userId) localStorage.setItem(STORAGE_KEY, userId);
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* storage can be unavailable (private mode); the session then lasts for the page lifetime */
  }
}

function clearStoredTokens(): void {
  try {
    localStorage.removeItem(ACCESS_TOKEN_KEY);
  } catch {
    /* ignore storage failures */
  }
  writeStoredUserId(null);
}

function broadcastLogout(): void {
  if (typeof BroadcastChannel === "undefined") return;
  try {
    const channel = new BroadcastChannel(AUTH_BROADCAST_CHANNEL);
    channel.postMessage({ type: "logout" });
    channel.close();
  } catch {
    /* BroadcastChannel may be blocked in restricted contexts; storage event covers fallback */
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const dispatch = useAppDispatch();
  const userId = useAppSelector(selectSession).user?.id;

  useEffect(() => {
    const storedUserId = readStoredUserId();
    if (!storedUserId) return;
    void dispatch(restoreSession(storedUserId))
      .unwrap()
      .then((restored) => {
        if (!restored) writeStoredUserId(null);
      });
  }, [dispatch]);

  const clearLocalSession = useCallback(() => {
    clearStoredTokens();
    queryClient.clear();
    dispatch(signedOut());
  }, [queryClient, dispatch]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (
        (event.key === STORAGE_KEY || event.key === ACCESS_TOKEN_KEY) &&
        event.newValue === null
      ) {
        clearLocalSession();
      }
    };
    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        channel = new BroadcastChannel(AUTH_BROADCAST_CHANNEL);
        channel.onmessage = (event: MessageEvent<{ type?: string }>) => {
          if (event.data?.type === "logout") clearLocalSession();
        };
      } catch {
        channel = null;
      }
    }
    window.addEventListener("scw:unauthorized", clearLocalSession);
    window.addEventListener("storage", onStorage);
    const refreshQueries = () =>
      void queryClient.invalidateQueries({
        predicate: (query) =>
          WORKFLOW_KEYS.includes(String(query.queryKey[0])) ||
          (query.queryKey[0] === "resource" &&
            [
              "audit",
              "documents",
              "contract-drafts",
              "milestone-templates",
            ].includes(String(query.queryKey[1]))),
      });
    window.addEventListener("scw:workflow-changed", refreshQueries);
    return () => {
      window.removeEventListener("scw:unauthorized", clearLocalSession);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("scw:workflow-changed", refreshQueries);
      channel?.close();
    };
  }, [queryClient, clearLocalSession]);

  const finalizeAuthenticated = useCallback(
    (user: User) => {
      writeStoredUserId(user.id);
      queryClient.clear();
      return user;
    },
    [queryClient],
  );

  const start = useCallback(
    (user: User) => {
      dispatch(signedIn(user));
      // Password renewal keeps the same principal and must not unmount guarded routes.
      if (user.id === userId) {
        writeStoredUserId(user.id);
        void queryClient.invalidateQueries();
        return user;
      }
      return finalizeAuthenticated(user);
    },
    [dispatch, finalizeAuthenticated, queryClient, userId],
  );

  const signIn = useCallback(
    async (email: string, password: string) =>
      finalizeAuthenticated(
        await dispatch(signInWithPassword({ email, password })).unwrap(),
      ),
    [dispatch, finalizeAuthenticated],
  );

  const signInDemo = useCallback(
    async (email: string) =>
      finalizeAuthenticated(await dispatch(signInWithDemo(email)).unwrap()),
    [dispatch, finalizeAuthenticated],
  );

  const signUp = useCallback(
    async (input: SignUpInput) =>
      finalizeAuthenticated(await dispatch(signUpOrganization(input)).unwrap()),
    [dispatch, finalizeAuthenticated],
  );

  const completeOAuth = useCallback(
    async (input: OAuthCallbackInput) =>
      finalizeAuthenticated(await dispatch(completeOAuthLogin(input)).unwrap()),
    [dispatch, finalizeAuthenticated],
  );

  const refresh = useCallback(async () => {
    const user = await dispatch(refreshSessionThunk()).unwrap();
    if (user) return finalizeAuthenticated(user);
    clearStoredTokens();
    queryClient.clear();
    return null;
  }, [dispatch, finalizeAuthenticated, queryClient]);

  const signOut = useCallback(() => {
    void dispatch(signOutSession());
    clearStoredTokens();
    queryClient.clear();
    broadcastLogout();
  }, [dispatch, queryClient]);

  const value = useMemo(
    () => ({
      signIn,
      signInDemo,
      signUp,
      completeOAuth,
      refresh,
      signOut,
      adopt: start,
    }),
    [signIn, signInDemo, signUp, completeOAuth, refresh, signOut, start],
  );

  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  );
}

/** Same shape as before the Redux store: screens keep calling useSession() unchanged. */
export function useSession(): SessionValue {
  const actions = useContext(SessionContext);
  const { user, restoring, status, error } = useAppSelector(selectSession);
  if (!actions)
    throw new Error("useSession must be used inside <SessionProvider>");
  const matrix = useQuery({
    queryKey: permissionMatrixKey(user?.id),
    queryFn: getEffectiveMatrix,
    enabled: !!user,
    staleTime: 30_000,
    refetchInterval: 30_000,
    retry: false,
  });
  const effectiveUser = useMemo(
    () =>
      user
        ? {
            ...user,
            permissions: grantsFor(
              matrix.isError ? undefined : matrix.data,
              user.role,
            ),
          }
        : null,
    [user, matrix.data, matrix.isError],
  );
  return {
    user: effectiveUser,
    restoring: restoring || (!!user && matrix.isPending),
    status,
    error,
    ...actions,
  };
}

/** For screens that only render for a signed-in user. */
export function useCurrentUser(): User {
  const { user } = useSession();
  if (!user) throw new Error("useCurrentUser called without a signed-in user");
  return user;
}

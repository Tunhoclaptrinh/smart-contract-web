import { useEffect } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";

export type LiveStatus = "connecting" | "live" | "offline";

/** Changes arriving together refresh open queries once. */
const COALESCE_MS = 300;

/**
 * Screens re-read on focus/visibility restore, except the signing device whose own stream
 * must not be interrupted by re-reading its session.
 */
export const refreshedByLiveUpdates = (queryKey: readonly unknown[]) =>
  queryKey[0] !== "signing-device";

/**
 * Invalidates active cached queries so open screens fetch fresh data right away and
 * inactive ones refresh next time they mount.
 */
export const markChanged = (cache: QueryClient) =>
  cache.invalidateQueries({
    predicate: (query) => refreshedByLiveUpdates(query.queryKey),
    refetchType: "active",
  });

/**
 * Refreshes active queries when the user returns to the tab or focuses the window.
 * Background SSE `/notifications/stream` is not implemented by the backend services,
 * so this hook stays passive without opening failing stream connections.
 */
export function useLiveUpdates(userId: string): LiveStatus {
  const cache = useQueryClient();

  useEffect(() => {
    if (!userId) return;
    let pending: ReturnType<typeof setTimeout> | undefined;

    const refreshScreens = () => {
      if (pending) return;
      pending = setTimeout(() => {
        pending = undefined;
        void markChanged(cache);
      }, COALESCE_MS);
    };

    const onVisibility = () => {
      if (!document.hidden) refreshScreens();
    };
    const onFocus = () => refreshScreens();

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", onFocus);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", onFocus);
      if (pending) clearTimeout(pending);
    };
  }, [cache, userId]);

  return "offline";
}

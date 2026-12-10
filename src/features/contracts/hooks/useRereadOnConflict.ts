import { useQueryClient, type QueryKey } from "@tanstack/react-query";
import { problemOf } from "../lib/draftForm";

/**
 * An `onError` for a write at the version read: on 409 VERSION_CONFLICT the query holding that
 * version is read again, so the next try sends the version someone else saved instead of failing
 * with the same conflict until the page is reloaded. Other errors are left to `then`.
 */
export function useRereadOnConflict(queryKey: QueryKey) {
  const queryClient = useQueryClient();
  return (error: unknown) => {
    if (problemOf(error).code === "VERSION_CONFLICT")
      void queryClient.invalidateQueries({ queryKey });
  };
}

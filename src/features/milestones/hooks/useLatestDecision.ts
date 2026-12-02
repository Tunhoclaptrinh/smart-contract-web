import { ApiError } from "@scw/api-client";
import { useQuery } from "@tanstack/react-query";
import { usePermission } from "@/shared/auth/Can";
import { useSession } from "@/shared/auth/session";
import { getLatestDecision } from "../api";

export function useLatestDecision(milestoneId?: string) {
  const { user } = useSession();
  const permitted = usePermission("engine:read");
  const query = useQuery({
    queryKey: ["decision-latest", user?.organizationId, user?.id, milestoneId],
    queryFn: async ({ signal }) => {
      try {
        return await getLatestDecision(milestoneId!, signal);
      } catch (error) {
        if (
          error instanceof ApiError &&
          error.status === 404 &&
          error.code === "DECISION_NOT_FOUND"
        )
          return null;
        throw error;
      }
    },
    enabled: permitted && !!milestoneId,
    retry: false,
    staleTime: 30_000,
  });
  const denied = query.error instanceof ApiError && query.error.status === 403;
  return {
    ...query,
    data: permitted && !denied ? query.data : undefined,
    permitted,
    refetch: async () => {
      if (permitted) await query.refetch();
    },
  };
}

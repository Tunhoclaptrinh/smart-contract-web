import { useQuery } from "@tanstack/react-query";
import { getExecution, milestoneProcessing } from "../api";

/**
 * The milestone a `/<contract>/<no>` route names. Only execution says which id the milestone has;
 * when it cannot be reached (or has no such milestone) `milestoneId` is undefined. The id is never
 * built from the contract id and the sequence: nothing confirms that is how execution names it.
 */
export function useMilestoneRef(
  contractId: string,
  sequence: number,
  enabled = true,
) {
  const execution = useQuery({
    queryKey: ["milestones", "execution", contractId],
    queryFn: ({ signal }) => getExecution(contractId, signal),
    enabled,
    retry: false,
    // A failed read must not restart each time a component using it mounts (that flips the
    // screen between loading and loaded forever).
    staleTime: 30_000,
    refetchInterval: ({ state }) =>
      milestoneProcessing(
        state.data?.milestones.find((item) => item.sequence === sequence),
      )
        ? 1800
        : false,
  });
  const milestone = execution.data?.milestones.find(
    (item) => item.sequence === sequence,
  );
  return {
    execution,
    contract: execution.data?.contract,
    milestone,
    milestoneId: milestone?.id,
    // `isFetched` stays true while an errored read is retried; `isPending` would not.
    settled: enabled && execution.isFetched,
  };
}

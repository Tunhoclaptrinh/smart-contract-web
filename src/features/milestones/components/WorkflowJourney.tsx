import { useQuery } from "@tanstack/react-query";
import { executionQuery } from "../api";
import { MilestoneJourney, type JourneyStage } from "./MilestoneJourney";
import { UnavailablePanel } from "./UnavailablePanel";
export function WorkflowJourney({
  contractId,
  sequence,
  current,
}: {
  contractId: string;
  sequence: number;
  current: JourneyStage;
}) {
  const view = useQuery(executionQuery(contractId));
  const milestone = view.data?.milestones.find(
    (row) => row.sequence === sequence,
  );
  return milestone ? (
    <MilestoneJourney
      milestone={milestone}
      contract={view.data?.contract}
      current={current}
    />
  ) : (
    <UnavailablePanel featureKey="service" />
  );
}

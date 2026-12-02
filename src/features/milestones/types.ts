import type * as Workflow from "@scw/contracts";

/** Ported presentation models use canonical whole-VND strings at every monetary field. */
export type WholeVnd<T> = T extends readonly (infer Item)[]
  ? WholeVnd<Item>[]
  : T extends object
    ? {
        [
          Key in keyof T as Key extends `${infer Prefix}Million`
            ? `${Prefix}Vnd`
            : Key
        ]: WholeVnd<T[Key]>;
      }
    : T;

export type AcceptanceRequest = WholeVnd<Workflow.AcceptanceRequest>;
export type Amendment = WholeVnd<Workflow.Amendment>;
export type ApprovalSlot = WholeVnd<Workflow.ApprovalSlot>;
export type ApprovalView = WholeVnd<Workflow.ApprovalView>;
export type Attachment = WholeVnd<Workflow.Attachment>;
export type ClassifiedEvent = WholeVnd<Workflow.ClassifiedEvent>;
export type ContractLifecycle = WholeVnd<Workflow.ContractLifecycle>;
export type ContractNotice = WholeVnd<Workflow.ContractNotice>;
export type ContractOverview = WholeVnd<Workflow.ContractOverview>;
export type Decision = WholeVnd<Workflow.Decision>;
export type EventRow = WholeVnd<Workflow.EventRow>;
export type EvidenceSlot = WholeVnd<Workflow.EvidenceSlot>;
export type EvidenceWorkspace = WholeVnd<Workflow.EvidenceWorkspace>;
export type ExceptionRequest = WholeVnd<Workflow.ExceptionRequest>;
export type InvoiceData = WholeVnd<Workflow.InvoiceData>;
export type LifecycleStage = WholeVnd<Workflow.LifecycleStage>;
export type LifecycleStageState = WholeVnd<Workflow.LifecycleStageState>;
export type Liquidation = WholeVnd<Workflow.Liquidation>;
export type MilestoneDetail = WholeVnd<Workflow.MilestoneDetail>;
export type MilestoneRow = WholeVnd<Workflow.MilestoneRow>;
export type MilestoneStatus = WholeVnd<Workflow.MilestoneStatus>;
export type PaymentInstruction = WholeVnd<Workflow.PaymentInstruction>;
export type PendingItem = WholeVnd<Workflow.PendingItem>;
export type PersonRef = WholeVnd<Workflow.PersonRef>;
export type Requirement = WholeVnd<Workflow.Requirement>;
export type Role = WholeVnd<Workflow.Role>;
export type RuleOutcome = WholeVnd<Workflow.RuleOutcome>;
export type Side = WholeVnd<Workflow.Side>;
export type SmartContractView = WholeVnd<Workflow.SmartContractView>;
export type TaskGroup = WholeVnd<Workflow.TaskGroup>;
export type TaskKind = WholeVnd<Workflow.TaskKind>;
export type TaskRow = WholeVnd<Workflow.TaskRow>;
export type TaskWaitingFor = WholeVnd<Workflow.TaskWaitingFor>;
export type TimelineEntry = WholeVnd<Workflow.TimelineEntry>;
export type TimelinePoint = WholeVnd<Workflow.TimelinePoint>;
export type WaitingOn = WholeVnd<Workflow.WaitingOn>;

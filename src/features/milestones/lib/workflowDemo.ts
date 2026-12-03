import { useSyncExternalStore } from "react";
import type { Milestone } from "../api";
import type { Evaluation } from "../types";

export function demoPaymentReadiness(
  milestone: Milestone,
  closed: boolean,
  evaluation?: Pick<Evaluation, "paysOut">,
) {
  const outstanding = milestone.pending.filter((item) => item.state !== "DONE");
  if (
    milestone.status === "ON_HOLD" ||
    outstanding.some(({ kind }) => kind === "DISPUTE")
  )
    return "held";
  if (outstanding.some(({ kind }) => kind !== "PAYMENT"))
    return "pendingConditions";
  if (closed || (evaluation && !evaluation.paysOut)) return "notPayable";
  if (
    milestone.status === "PENDING_EVALUATION" ||
    milestone.status === "ELIGIBLE_FOR_PAYMENT" ||
    (milestone.status === "PAID_WITH_PENALTY" && evaluation)
  )
    return "ready";
  return "notPayable";
}

type AcceptanceState = "NONE" | "OPEN" | "CONFIRMED" | "DECLINED";
type PaymentState = "NONE" | "APPROVED" | "SENT";

export const demoPaymentHash = "#demo-payment";

const demoUpdate = "tv4-demo-update";
const subscribeDisabled = () => () => {};

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(demoUpdate, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(demoUpdate, onChange);
  };
}

/** Only UI samples use this store. The execution and payment clients never read from it. */
function useDemoState<State extends string>(
  milestoneId: string | undefined,
  field: string,
  states: readonly State[],
) {
  const key = milestoneId ? `btl:tv4-demo:${milestoneId}:${field}` : undefined;
  const value = useSyncExternalStore(key ? subscribe : subscribeDisabled, () =>
    key ? localStorage.getItem(key) : null,
  );
  const state = states.find((candidate) => candidate === value) ?? states[0];
  return [
    state,
    (next: State) => {
      if (!key) return;
      localStorage.setItem(key, next);
      window.dispatchEvent(new Event(demoUpdate));
    },
  ] as const;
}

export function useDemoAcceptance(milestoneId: string) {
  return useDemoState<AcceptanceState>(milestoneId, "acceptance", [
    "NONE",
    "OPEN",
    "CONFIRMED",
    "DECLINED",
  ]);
}

export function useDemoPayment(
  milestone: Milestone | undefined,
  closed: boolean,
  evaluation?: Evaluation,
) {
  const readiness = milestone
    ? demoPaymentReadiness(milestone, closed, evaluation)
    : "notPayable";
  const amount = evaluation?.amounts.payableVnd ?? milestone?.plannedVnd ?? "0";
  const canPay =
    readiness === "ready" && /^[0-9]+$/.test(amount) && BigInt(amount) > 0n;
  const [state, setState] = useDemoState<PaymentState>(
    milestone?.id,
    `payment:${amount}`,
    ["NONE", "APPROVED", "SENT"],
  );
  return { readiness, amount, canPay, state, setState };
}

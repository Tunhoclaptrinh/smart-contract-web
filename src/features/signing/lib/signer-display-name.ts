import type { SignStepView } from "../types";

/** Display labels never replace the user IDs used for placements and authorization. */
export function signerDisplayName(
  step: Pick<SignStepView, "signerUserId" | "signerName">,
  currentUser: { id: string; displayName: string } | null,
  unavailable: string,
): string {
  if (
    currentUser &&
    step.signerUserId === currentUser.id &&
    currentUser.displayName.trim()
  )
    return currentUser.displayName.trim();
  const name = step.signerName?.trim();
  return name && name !== step.signerUserId ? name : unavailable;
}

import { ApiError } from "@scw/api-client";
import type { SigningSessionRecord as SigningSession } from "../types";

export const signingErrorCode = (error: unknown) =>
  error instanceof ApiError ? error.code : "UNKNOWN";
export function canSignStep(
  session: SigningSession,
  stepNo: number,
  userId: string,
) {
  return (
    session.status === "IN_PROGRESS" &&
    session.steps.some(
      (step) =>
        step.stepNo === stepNo &&
        step.signerUserId === userId &&
        step.status === "CURRENT",
    )
  );
}
export const DEVICE_CODE_LENGTH = 4;
export const isDeviceCode = (value: string) =>
  value.length === DEVICE_CODE_LENGTH && /^\d+$/.test(value);
export const isSha256 = (value: string) => /^[a-f0-9]{64}$/i.test(value);

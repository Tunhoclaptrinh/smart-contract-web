import { useQuery } from "@tanstack/react-query";
import { ApiError } from "@scw/api-client";
import {
  getDeviceChallenge,
  getSigningSession,
  listSigningSessions,
} from "../api";

/** Discover the caller's actual pending challenges; absence is an idle device, not a fake request. */
export function useContractSigningDevice(userId: string, enabled = true) {
  return useQuery({
    queryKey: ["signing-device", "inbox", userId],
    enabled,
    retry: false,
    refetchInterval: 5000,
    queryFn: async ({ signal }) => {
      const sessions = await listSigningSessions(signal);
      const pending = await Promise.all(
        sessions
          .filter(
            (session) =>
              session.status === "IN_PROGRESS" &&
              session.userStepStatus === "CURRENT",
          )
          .map(async (summary) => {
            const session = await getSigningSession(summary.id, signal);
            const step = session.steps.find(
              (entry) =>
                entry.signerUserId === userId && entry.status === "CURRENT",
            );
            if (!step) return null;
            try {
              const challenge = await getDeviceChallenge(
                session.id,
                step.stepNo,
                signal,
              );
              return challenge.status === "PENDING" ||
                challenge.status === "PENDING_PROVIDER"
                ? { sessionId: session.id, stepNo: step.stepNo }
                : null;
            } catch (error) {
              if (
                error instanceof ApiError &&
                error.status === 404 &&
                error.code === "DEVICE_CHALLENGE_NOT_FOUND"
              )
                return null;
              throw error;
            }
          }),
      );
      return { sessions, pending: pending.filter((entry) => entry !== null) };
    },
  });
}

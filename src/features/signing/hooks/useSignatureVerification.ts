import { useId } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCurrentUser } from "@/shared/auth/session";
import { checkFile, getVerification, signingKeys } from "../api";
import type { FileCheckResult, SigningVerificationResult } from "../types";

type VerificationResult = {
  checkedFile?: FileCheckResult;
  detail?: SigningVerificationResult;
};

export function useSignatureVerification({
  contractId,
  enabled,
  completedHash,
  file,
  round,
}: {
  contractId: string;
  enabled: boolean;
  completedHash?: string;
  file?: File;
  round?: number;
}) {
  const user = useCurrentUser();
  const screenId = useId();
  const client = useQueryClient();
  const queryKey = [
    ...signingKeys.verification(contractId),
    user.id,
    completedHash ? "completed" : screenId,
    completedHash,
    round,
  ];

  return useQuery({
    queryKey,
    queryFn: async (): Promise<VerificationResult> => {
      const previous = client.getQueryData<VerificationResult>(queryKey);
      const checkedFile =
        previous?.checkedFile ?? (file ? await checkFile(file) : undefined);
      const targetId = checkedFile
        ? checkedFile.outcome === "VALID"
          ? checkedFile.contractId
          : undefined
        : contractId;
      if (!targetId) return { checkedFile };
      const detail = await getVerification(
        targetId,
        previous?.detail?.verificationId,
        previous?.detail?.documentSha256,
      );
      return { checkedFile, detail };
    },
    enabled,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchInterval: (query) =>
      query.state.data?.detail?.verificationStatus === "VERIFYING"
        ? 1000
        : false,
  });
}

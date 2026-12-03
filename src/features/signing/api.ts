import { platform } from "@/shared/api/platform";
import type {
  DeviceChallenge,
  PublicVerification,
  SignaturePosition,
  SigningDocument,
  SigningSession,
  SigningSessionSummary,
  SigningSetup,
  SignMethod,
  SignResult,
  Verification,
} from "./transport";

const sessionPath = (id: string) =>
  `/signing-sessions/${encodeURIComponent(id)}`;
const stepPath = (id: string, step: number) =>
  `${sessionPath(id)}/steps/${step}`;
const documentPath = (id: string) => `/documents/${encodeURIComponent(id)}`;
export const listSigningSessions = (signal?: AbortSignal) =>
  platform.get<SigningSessionSummary[]>("/signing-sessions", signal);

/** A logical operation keeps the same key when its transport request is retried. */
export const newSigningOperationKey = () => crypto.randomUUID();

function idempotentPost<T>(path: string, body: unknown, key: string) {
  return platform.request<T>(path, {
    method: "POST",
    headers: { "Idempotency-Key": key },
    body: JSON.stringify(body),
  });
}

export const getSigningSetup = (contractId: string, signal?: AbortSignal) =>
  platform.get<SigningSetup>(
    `/signing-sessions/contracts/${encodeURIComponent(contractId)}/setup`,
    signal,
  );

export const generateSigningDocument = (contractId: string) =>
  platform.post<SigningDocument>(
    `/signing-sessions/contracts/${encodeURIComponent(contractId)}/document`,
    {},
  );

export const getSigningDocument = (id: string, signal?: AbortSignal) =>
  platform.get<SigningDocument>(documentPath(id), signal);

/** Content requires the bearer header; a plain iframe URL cannot authenticate it. */
export const downloadSigningDocument = (id: string, signal?: AbortSignal) =>
  platform.download(`${documentPath(id)}/content`, { signal });

export const saveSignaturePositions = (
  id: string,
  positions: SignaturePosition[],
) =>
  platform.put<SigningDocument>(`${documentPath(id)}/signature-positions`, {
    positions,
  });

/** Signers and required-signature policy come from the authoritative contract. */
export const createSigningSession = (contractId: string, documentId: string) =>
  platform.post<SigningSession>("/signing-sessions", {
    contractId,
    documentId,
  });

export const getSigningSession = (id: string, signal?: AbortSignal) =>
  platform.get<SigningSession>(sessionPath(id), signal);

export const signStep = (
  id: string,
  step: number,
  input: {
    method: SignMethod;
    documentSha256: string;
    deviceApproval?: boolean;
  },
  operationKey: string,
) =>
  idempotentPost<SignResult>(`${stepPath(id, step)}/sign`, input, operationKey);

export const rejectSigningStep = (
  id: string,
  step: number,
  reason: string,
  operationKey: string,
) =>
  idempotentPost<SigningSession>(
    `${stepPath(id, step)}/reject`,
    { reason },
    operationKey,
  );

export const correctSigningSession = (
  id: string,
  documentId: string,
  operationKey: string,
) =>
  idempotentPost<SigningSession>(
    `${sessionPath(id)}/correct`,
    { documentId },
    operationKey,
  );

export const getDeviceChallenge = (
  id: string,
  step: number,
  signal?: AbortSignal,
) => platform.get<DeviceChallenge>(`${stepPath(id, step)}/challenge`, signal);

export const approveSigningDevice = (id: string, step: number, code: string) =>
  platform.post<{ status: "APPROVED" }>(`${stepPath(id, step)}/challenge`, {
    code,
  });

export const startSignatureVerification = (signingSessionId: string) =>
  platform.post<Verification>("/verifications", {
    signingSessionId,
    kind: "SIGNATURE",
  });

export const getSignatureVerification = (id: string, signal?: AbortSignal) =>
  platform.get<Verification>(
    `/verifications/${encodeURIComponent(id)}`,
    signal,
  );

export const verifyPublicHash = (hash: string, signal?: AbortSignal) =>
  platform.get<PublicVerification>(
    `/public/verify?${new URLSearchParams({ hash })}`,
    signal,
  );

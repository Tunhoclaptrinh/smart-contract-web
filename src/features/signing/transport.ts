/** Transport types owned by signing-service; no browser-side workflow decisions. */
export type SignMethod =
  "USB_TOKEN" | "VNPT_SMARTCA" | "VIETTEL_MYSIGN" | "IMAGE";

export interface SignaturePosition {
  signerUserId: string;
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SigningStep {
  proof?: {
    provider?: string;
    keyFingerprint?: string;
    payload?: Record<string, unknown>;
  } | null;
  stepNo: number;
  signerUserId: string;
  signerName: string;
  organizationId: string;
  party: "BUYER" | "SUPPLIER";
  status: "WAITING" | "CURRENT" | "SIGNED";
  method: SignMethod | null;
  signedAt: string | null;
  lastRejection?: { reason: string; at: string; revision: number };
}

export interface SigningSession {
  contractSnapshot?: {
    contract?: { title?: string; valueVnd?: string };
    parties?: { supplier?: { id?: string; name?: string } };
    ruleSet?: { id?: string; version?: string; hash?: string };
  };
  id: string;
  contractId: string;
  documentId: string;
  documentSha256: string;
  organizationId: string;
  createdByUserId?: string;
  status: "IN_PROGRESS" | "CHANGES_REQUIRED" | "COMPLETED" | "CANCELLED";
  digitalSignatureRequired: boolean;
  steps: SigningStep[];
  signaturePositions?: SignaturePosition[];
  previousSessionId?: string;
  supersededBySessionId?: string;
}

export interface SigningSetup {
  title: string;
  status: string;
  documentId: string | null;
  signers: Pick<
    SigningStep,
    "stepNo" | "signerUserId" | "signerName" | "organizationId" | "party"
  >[];
}

export interface SigningDocument {
  id: string;
  name: string;
  contractId: string | null;
  sha256: string;
  mediaType: string;
  size: number;
  frozen: boolean;
  sealed: boolean;
  sealedAt: string | null;
  signaturePositions?: SignaturePosition[];
}

export interface SigningSessionSummary {
  id: string;
  contractId: string;
  title: string;
  status: SigningSession["status"];
  userStepStatus: SigningStep["status"] | null;
}

export interface SignResult {
  status: "SIGNED" | "PENDING_PROVIDER";
  session?: SigningSession;
  requestId?: string;
}

export interface DeviceChallenge {
  status: string;
  code?: string;
  expiresAt?: string;
}

export interface Verification {
  id: string;
  status: "VERIFYING" | "VERIFIED" | "REJECTED";
  documentId: string | null;
  signingSessionId: string | null;
  reason?: string | null;
  evidence?: {
    checkedAt: string;
    contentIntact: boolean;
    certificateStatus: "VALID" | "REVOKED" | "EXPIRED" | "NOT_CHECKED";
    mode: "SIMULATED" | "CONTENT_ONLY";
    revocationChecked: boolean;
    timestampVerified: boolean;
    signatures: {
      stepNo: number;
      signerUserId: string;
      cryptoValid: boolean;
    }[];
  };
}

export interface PublicVerification {
  status: "VALID" | "UNKNOWN" | "INVALID";
  level?: "SIMULATED";
  reason?: string;
  documentId?: string;
  contractId?: string;
  sha256?: string;
  sealedAt?: string;
  multipleMatches?: boolean;
}

export type {
  Digitization,
  DigitizedMilestone,
  PdfPagePreview,
  Rect,
  SignatureSlot,
  SignerCertificate,
  SigningConfig,
  SigningOverview,
  SigningRequestStatus,
  SignMethod,
  SignStep,
  SignStepStatus,
  SignStepView,
  SlotLook,
  SlotMap,
  SourceClause,
  SourceClauseKind,
  SourceStatus,
  VerificationResult,
  VerifiedSignature,
} from "@scw/contracts";
export type { Side as SignParty } from "@scw/contracts";

import type { ContractState } from "@/features/contracts/types";
import type {
  SigningRequest as BaseSigningRequest,
  VerificationResult as BaseVerificationResult,
} from "@scw/contracts";
import type {
  SignMethod,
  SignParty,
  SignStepStatus,
  SigningConfig,
  SigningOverview,
} from "./types";

/** Result of checking a dropped PDF file against real `/public/verify`. */
export type FileCheckOutcome =
  "VALID" | "UNKNOWN" | "INVALID" | "NO_SIGNATURE" | "NOT_PDF" | "UNVERIFIED";

export interface FileCheckResult {
  outcome: FileCheckOutcome;
  signatureCount?: number;
  sha256?: string;
  documentSha256?: string;
  contractId?: string | null;
  documentId?: string;
  sealedAt?: string;
  reason?: string;
}

/** Normalized signature coordinates stored on btl-backend-signing `DocumentRecord` (`0..1`). */
export interface SignaturePositionDto {
  signerUserId: string;
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DocumentRecord {
  id: string;
  name: string;
  contractId: string | null;
  organizationId: string;
  sha256: string;
  purpose: "PRIMARY" | "APPENDIX" | "EVIDENCE";
  size: number;
  mediaType: string;
  kind: "PDF" | "DOCX" | "XLSX" | "PNG" | "JPEG";
  frozen: boolean;
  sealed: boolean;
  sealedAt: string | null;
  signaturePositions?: SignaturePositionDto[];
}

export interface SigningSetupSigner {
  stepNo: number;
  signerUserId: string;
  signerName: string;
  party: SignParty;
  organizationId: string;
}

export interface SigningSetupResponse {
  title: string;
  status: ContractState;
  documentId?: string;
  signers: SigningSetupSigner[];
}

export interface SigningSessionSummary {
  id: string;
  contractId: string;
  contractCode?: string;
  title: string;
  status: "IN_PROGRESS" | "CHANGES_REQUIRED" | "COMPLETED" | "CANCELLED";
  nextSignerName: string | null;
  userStepStatus: "WAITING" | "CURRENT" | "SIGNED" | null;
}

export interface SigningSessionStepRecord {
  stepNo: number;
  signerUserId: string;
  signerName: string;
  party: SignParty;
  organizationId: string;
  status: SignStepStatus;
  lastRejection?: { reason: string; at: string; revision: number };
  method: SignMethod | null;
  signedAt: string | null;
  proof?: {
    provider: string;
    payload: Record<string, unknown>;
    publicKey?: string;
    keyFingerprint?: string;
    signature?: string;
    hash?: string;
    transactionId?: string;
  } | null;
}

export interface SigningSessionRecord {
  id: string;
  version?: number;
  contractId: string;
  createdByUserId?: string;
  previousSessionId?: string;
  supersededBySessionId?: string;
  organizationId: string;
  documentId: string;
  documentSha256: string;
  signaturePositions?: SignaturePositionDto[];
  digitalSignatureRequired: boolean;
  status: "IN_PROGRESS" | "CHANGES_REQUIRED" | "COMPLETED" | "CANCELLED";
  steps: SigningSessionStepRecord[];
  contractSnapshot?: {
    contract?: {
      id?: string;
      code?: string;
      title?: string;
      valueVnd?: string;
    };
    parties?: {
      buyer?: { id?: string; name?: string };
      supplier?: { id?: string; name?: string };
    };
    milestones?: Array<{ sequence: number; name?: string }>;
    ruleSet?: { id?: string; version?: string };
  };
}

export interface SigningScreenConfig extends SigningConfig {
  sourceContractMissing?: boolean;
  sessionId?: string;
  sessionStatus?: SigningSessionRecord["status"];
  contractState?: ContractState;
  valueVnd: string;
  documentFrozen: boolean;
  ruleSetId?: string;
  ruleSetVersion?: string;
  canStartSession: boolean;
}

export interface SigningScreenOverview
  extends
    SigningOverview,
    Pick<
      SigningScreenConfig,
      | "sessionId"
      | "sessionStatus"
      | "contractState"
      | "valueVnd"
      | "documentFrozen"
      | "ruleSetId"
      | "ruleSetVersion"
      | "canStartSession"
      | "sourceContractMissing"
    > {}

export interface DeviceChallengeResponse {
  status:
    | "PENDING"
    | "PENDING_PROVIDER"
    | "APPROVED"
    | "SIGNED"
    | "REJECTED"
    | "EXPIRED";
  code?: string;
  expiresAt?: string;
  method?: SignMethod;
  confirmationMode?: "TOKEN_PIN" | "APP_APPROVAL" | "MESSAGE_OTP";
  transactionId?: string;
  hash?: string;
}

export type SigningRequest = BaseSigningRequest & {
  deviceStatus?: DeviceChallengeResponse["status"];
};

export interface VerificationEvidence {
  checkedAt: string;
  contentIntact: boolean;
  certificateStatus: "VALID" | "REVOKED" | "EXPIRED" | "NOT_CHECKED";
  mode: "SIMULATED" | "CONTENT_ONLY";
  revocationChecked: boolean;
  timestampVerified: boolean;
  timestampAt?: string;
  invoiceLookup: { matched: boolean; source: string } | null;
  signatures: Array<{
    stepNo: number;
    signerUserId: string;
    cryptoValid: boolean;
  }>;
}

export interface VerificationJobRecord {
  id: string;
  documentId: string | null;
  signingSessionId: string | null;
  evidenceId: string | null;
  kind: "SIGNATURE" | "CERTIFICATE" | "INVOICE" | "DOCUMENT";
  status: "VERIFYING" | "VERIFIED" | "REJECTED";
  organizationId: string;
  reason?: string | null;
  evidence?: VerificationEvidence;
}

export interface SigningVerificationResult extends BaseVerificationResult {
  sessionStatus: SigningSessionRecord["status"];
  documentSha256?: string;
  verificationError?: unknown;
  verificationId?: string;
  verificationStatus?: VerificationJobRecord["status"];
  certificateStatus?: VerificationEvidence["certificateStatus"];
}

export interface PublicVerifyResponse {
  status: "VALID" | "UNKNOWN" | "INVALID";
  sha256: string;
  documentSha256?: string;
  level?: "SIMULATED";
  multipleMatches?: boolean;
  documentId?: string;
  contractId?: string | null;
  sealedAt?: string;
  reason?: string;
}

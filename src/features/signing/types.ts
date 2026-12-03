import type { Role, Side } from "@scw/contracts";
export type Origin = "DATA_PACK" | "SEED" | "APP";

export type SignMethod =
  "USB_TOKEN" | "VNPT_SMARTCA" | "VIETTEL_MYSIGN" | "IMAGE";
export type SignStepStatus = "WAITING" | "CURRENT" | "SIGNED";

export interface SignStep {
  stepNo: number;
  party: Side;
  signerUserId: string;
  signerName: string;
  signerTitle: string;
  signerRole: Role | null;
  organizationId: string;
  /** The last step must carry a digital signature (no signature image). */
  isFinal: boolean;
  status: SignStepStatus;
  signedAt: string | null;
  method: SignMethod | null;
  proofSource?: "LOCAL_ED25519" | "HTTP_ED25519_BRIDGE" | "REMOTE_CA";
  localProof?:
    | {
        provider: "LOCAL_ED25519";
        payload: Record<string, unknown>;
        publicKey: string;
        keyFingerprint: string;
        signature: string;
      }
    | RemoteSignatureProof;
}

/** A certificate of the remote signing provider's (demo) CA, in canonical JSON. */
export interface RemoteSignerCertificate {
  version: 1;
  serial: string;
  subject: { subscriberId: string; commonName: string; organization: string };
  issuer: { commonName: string; keyFingerprint: string };
  publicKey: string;
  keyFingerprint: string;
  notBefore: string;
  notAfter: string;
  keyUsage: string[];
  policy: string;
  signature: string;
}

/**
 * A signature made by the remote signing service after the person confirmed on their device:
 * the payload CodeCash prepared, its hash, the signature over that hash and the certificate.
 */
export interface RemoteSignatureProof {
  provider: "REMOTE_CA";
  payload: Record<string, unknown>;
  hash: string;
  signature: string;
  keyFingerprint: string;
  transactionId: string;
  certificate: RemoteSignerCertificate;
}

export interface SignStepView extends SignStep {
  signerEmail?: string;
  organizationName: string;
}

export type SlotLook = "NAME_AND_TIME" | "WITH_TITLE";

/** Top-left coordinates in a 520-unit-wide page. Actual page height comes from PDF metadata. */
export interface SignatureSlot {
  page: number;
  x: number;
  y: number;
  w: number;
  h: number;
  look: SlotLook;
}

/** Slots keyed by sign step number. `null` means the step has no slot yet. */
export type SlotMap = Record<number, SignatureSlot | null>;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PdfPagePreview {
  pageNo: number;
  width?: number;
  height?: number;
  widthPt?: number;
  heightPt?: number;
  contentCheck?: "TEXT" | "MANUAL";
  anchors?: Array<{
    stepNo: number;
    x: number;
    y: number;
    w?: number;
    h?: number;
    signerName?: string;
    party?: Side;
  }>;
  heading: "ARTICLE_13" | "ARTICLE_14";
  textLineCount: number;
  hasSignatureBlock: boolean;
  /** Printed "representative" block of each signer: heading and name lines. */
  blocks: Array<{ stepNo: number; x: number; headingY: number; nameY: number }>;
  blockedZones: Rect[];
}

export interface SigningSummary {
  signed: number;
  total: number;
  steps: SignStepView[];
  origin: Origin;
}

export interface SigningConfig {
  effectiveAt?: string | null;
  sourceContractMissing?: boolean;
  contractState?: string;
  valueVnd?: string;
  documentFrozen?: boolean;
  contractCode: string;
  documentId?: string;
  documentSha256?: string;
  layoutVersion?: number;
  title: string;
  supplierName: string;
  valueMillion: string;
  fileName: string;
  pageCount: number;
  digitalSignatureRequired: boolean;
  origin: Origin;
  steps: SignStepView[];
  slots: SlotMap;
  previewPages: PdfPagePreview[];
}

export type SigningRequestStatus =
  "PENDING" | "COMPLETED" | "CANCELLED" | "REJECTED" | "EXPIRED";

export interface SigningRequest {
  id: string;
  contractCode: string;
  stepNo: number;
  method: SignMethod;
  status: SigningRequestStatus;
  code: string;
  sentAt: string;
  expiresAt: string;
  autoConfirmAt: string | null;
  documentDigest?: string;
  termsDigest?: string;
  /** Confirmed on a device through the remote signing service, not in this app. */
  remote?: boolean;
  /** Where the person confirms: the signing app on a phone, or a USB token. */
  channel?: "MOBILE_APP" | "USB_TOKEN" | null;
  /** The signing service's transaction, once the request reached it. */
  transactionId?: string | null;
  /** SHA-256 of the canonical payload the person signs (shown on both screens). */
  hash?: string | null;
  /** Why the request stopped when the service could not be reached. */
  failure?: string | null;
}

export interface SignerCertificate {
  holder: string;
  expiryMonth: number;
  expiryYear: number;
}

export interface SigningOverview extends SigningConfig {
  simulated: boolean;
  currentStepNo: number | null;
  myStepNo: number | null;
  lastMethod: SignMethod;
  certificates: Partial<Record<SignMethod, SignerCertificate>>;
  anySigned: boolean;
}

export type SignatureCheck = "VALID" | "INVALID" | "UNVERIFIED";

export interface VerifiedSignature {
  stepNo: number;
  party: Side;
  signerName: string;
  signedAt: string;
  method: SignMethod;
  certExpiryMonth: number;
  certExpiryYear: number;
  status: SignatureCheck;
  contentIntact: boolean;
  cryptoValid?: boolean;
  certificateTrusted?: boolean;
  proofBasis?: "DOCUMENT_BYTES" | "TERMS_SNAPSHOT";
  keyFingerprint?: string;
}

export interface VerificationResult {
  contractCode: string;
  stepCount: number;
  signatures: VerifiedSignature[];
  effectiveAt: string | null;
  milestonesOpened: number;
  origin: Origin;
}

/* ------------------------- Upload and digitisation ------------------------- */

export type { Side };

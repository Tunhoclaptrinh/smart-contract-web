import "./registerLocales";
import { ApiError } from "@scw/api-client";
import i18n from "@/i18n";
import { platform } from "@/shared/api/platform";
import { listPeople, renderContractSample } from "@/features/contracts/api";
import { contractSample } from "@/features/contracts/lib/sample";
import { openSigningPdf } from "./lib/pdf";
import { documentSlots } from "./lib/default-slots";
import { demoContractTitle } from "@/features/contracts/lib/demo-contract-title";
import type { Contract } from "@/features/contracts/types";
import { PAGE_WIDTH } from "./lib/signature-layout";
import { pageGeometry, type PdfTextItem } from "./lib/pdf-geometry";
import { signerDisplayName } from "./lib/signer-display-name";
import type {
  DeviceChallengeResponse,
  DocumentRecord,
  FileCheckResult,
  PdfPagePreview,
  PublicVerifyResponse,
  SignaturePositionDto,
  SigningRequest,
  SigningScreenConfig,
  SigningScreenOverview,
  SigningSessionRecord,
  SigningSessionSummary,
  SigningSetupResponse,
  SignMethod,
  SignStepView,
  SlotLook,
  SlotMap,
  VerificationJobRecord,
  VerifiedSignature,
} from "./types";

const LAST_METHOD_KEY = "scw.signing.lastMethod";
const LOOKS_KEY_PREFIX = "scw.signing.looks.";
const A4_WIDTH_PT = 595.28;
const A4_HEIGHT_PT = 841.89;
const A4_PAGE_HEIGHT = Math.round((A4_HEIGHT_PT / A4_WIDTH_PT) * PAGE_WIDTH);

export const signingKeys = {
  all: ["signing"] as const,
  list: () => ["signing", "sessions"] as const,
  config: (contractId: string) => ["signing", "config", contractId] as const,
  overview: (contractId: string, userId: string) =>
    ["signing", "overview", contractId, userId] as const,
  session: (idOrContractId: string) =>
    ["signing", "session", idOrContractId] as const,
  request: (contractId: string, stepNo: number) =>
    ["signing", "request", contractId, stepNo] as const,
  verification: (contractId: string) =>
    ["signing", "verification", contractId] as const,
};

export function errorCodeOf(error: unknown): string {
  if (error instanceof ApiError) return error.code;
  if (
    error &&
    typeof error === "object" &&
    "code" in error &&
    typeof (error as { code?: unknown }).code === "string"
  ) {
    return (error as { code: string }).code;
  }
  return "UNKNOWN";
}

function readStoredLooks(contractId: string): Record<number, SlotLook> {
  try {
    const raw = localStorage.getItem(`${LOOKS_KEY_PREFIX}${contractId}`);
    return raw ? (JSON.parse(raw) as Record<number, SlotLook>) : {};
  } catch {
    return {};
  }
}

function writeStoredLooks(contractId: string, slots: SlotMap): void {
  try {
    const looks: Record<number, SlotLook> = {};
    for (const [key, slot] of Object.entries(slots)) {
      if (slot?.look) looks[Number(key)] = slot.look;
    }
    localStorage.setItem(
      `${LOOKS_KEY_PREFIX}${contractId}`,
      JSON.stringify(looks),
    );
  } catch {
    /* ignore storage failures */
  }
}

export function readLastMethod(): SignMethod {
  try {
    const stored = localStorage.getItem(LAST_METHOD_KEY);
    if (
      stored === "USB_TOKEN" ||
      stored === "VNPT_SMARTCA" ||
      stored === "VIETTEL_MYSIGN" ||
      stored === "IMAGE"
    ) {
      return stored;
    }
  } catch {
    /* ignore storage failures */
  }
  return "VNPT_SMARTCA";
}

export function writeLastMethod(method: SignMethod): void {
  try {
    localStorage.setItem(LAST_METHOD_KEY, method);
  } catch {
    /* ignore storage failures */
  }
}

export function signingOperationKey() {
  return typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
        byte.toString(16).padStart(2, "0"),
      ).join("");
}

function idempotencyHeaders(): HeadersInit {
  return { "Idempotency-Key": signingOperationKey() };
}

function toMillionLabel(valueVnd: string): string {
  try {
    const clean = BigInt(valueVnd.trim());
    return (clean / 1_000_000n).toString();
  } catch {
    return valueVnd;
  }
}

function positionsToSlots(
  positions: SignaturePositionDto[] | undefined,
  steps: SignStepView[],
  pages: PdfPagePreview[],
  looks: Record<number, SlotLook>,
): SlotMap {
  if (!positions?.length) return {};
  const slots: SlotMap = {};
  for (const pos of positions) {
    const pageHeight =
      pages.find((page) => page.pageNo === pos.page)?.height ?? A4_PAGE_HEIGHT;
    const match = steps.find((step) => step.signerUserId === pos.signerUserId);
    if (!match) continue;
    slots[match.stepNo] = {
      page: pos.page,
      x: Math.round(pos.x * PAGE_WIDTH),
      y: Math.round(pos.y * pageHeight),
      w: Math.round(pos.width * PAGE_WIDTH),
      h: Math.round(pos.height * pageHeight),
      look: looks[match.stepNo] ?? "NAME_AND_TIME",
    };
  }
  return slots;
}

async function buildPreviewPages(
  documentId?: string,
): Promise<PdfPagePreview[]> {
  if (!documentId) return [];
  const pdf = await openSigningPdf(documentId);
  try {
    const pages: PdfPagePreview[] = [];
    for (let pageNo = 1; pageNo <= pdf.numPages; pageNo++) {
      const page = await pdf.getPage(pageNo);
      const viewport = page.getViewport({ scale: 1 });
      const text = await page.getTextContent();
      pages.push(
        pageGeometry(
          pageNo,
          viewport.width,
          viewport.height,
          text.items.flatMap((item): PdfTextItem[] =>
            "str" in item ? [item] : [],
          ),
        ),
      );
    }
    return pages;
  } finally {
    await pdf.loadingTask.destroy();
  }
}

/** A step as the signing flow shows it: with the reason its signer last gave to send it back. */
export type FlowStepView = SignStepView & {
  lastRejection?: { reason: string; at: string };
};

function mapSessionSteps(
  session: SigningSessionRecord,
  contract?: Contract | null,
): FlowStepView[] {
  const buyerName =
    session.contractSnapshot?.parties?.buyer?.name ??
    contract?.buyerName ??
    session.organizationId;
  const supplierName =
    session.contractSnapshot?.parties?.supplier?.name ??
    contract?.supplierName ??
    contract?.supplierId ??
    "";
  return session.steps.map((step, index) => ({
    stepNo: step.stepNo,
    party: step.party,
    signerUserId: step.signerUserId,
    signerName: step.signerName,
    signerTitle: "",
    signerRole: null,
    organizationId: step.organizationId,
    organizationName: step.party === "BUYER" ? buyerName : supplierName,
    isFinal: index === session.steps.length - 1,
    status: step.status,
    signedAt: step.signedAt,
    method: step.method,
    proofSource: step.method ? "LOCAL_ED25519" : undefined,
    localProof: step.proof as SignStepView["localProof"],
    ...(step.lastRejection && {
      lastRejection: {
        reason: step.lastRejection.reason,
        at: step.lastRejection.at,
      },
    }),
  }));
}

export async function listSigningSessions(
  signal?: AbortSignal,
): Promise<SigningSessionSummary[]> {
  const items = await platform.get<SigningSessionSummary[]>(
    "/signing-sessions",
    signal,
  );
  return items.map((item) => ({
    ...item,
    title: demoContractTitle(item.title, item.contractId),
  }));
}

export async function getSigningSession(
  idOrContractId: string,
  signal?: AbortSignal,
): Promise<SigningSessionRecord> {
  return platform.request<SigningSessionRecord>(
    `/signing-sessions/${encodeURIComponent(idOrContractId)}`,
    { signal, cache: "no-store" },
  );
}

export async function getSigningSetup(
  contractId: string,
): Promise<SigningSetupResponse> {
  return platform.get<SigningSetupResponse>(
    `/signing-sessions/contracts/${encodeURIComponent(contractId)}/setup`,
  );
}

export async function getDocumentRecord(id: string): Promise<DocumentRecord> {
  return platform.get<DocumentRecord>(`/documents/${encodeURIComponent(id)}`);
}

export async function downloadDocumentContent(
  id: string,
  signal?: AbortSignal,
): Promise<Blob> {
  return platform.download(`/documents/${encodeURIComponent(id)}/content`, {
    signal,
  });
}

export function downloadSignedDocumentContent(id: string): Promise<Blob> {
  return platform.download(
    `/documents/${encodeURIComponent(id)}/signed-content`,
  );
}

export async function generateContractDocument(
  contractId: string,
): Promise<DocumentRecord> {
  return platform.post<DocumentRecord>(
    `/signing-sessions/contracts/${encodeURIComponent(contractId)}/document`,
    {},
  );
}

export async function uploadPrimaryDocument(
  contractId: string,
  file: File,
): Promise<DocumentRecord> {
  const form = new FormData();
  form.append("file", file);
  form.append("contractId", contractId);
  form.append("purpose", "PRIMARY");
  return platform.request<DocumentRecord>("/documents", {
    method: "POST",
    body: form,
  });
}

export async function createSigningSession(input: {
  contractId: string;
  documentId?: string;
  digitalSignatureRequired?: boolean;
}): Promise<SigningSessionRecord> {
  return platform.post<SigningSessionRecord>("/signing-sessions", input);
}

async function tryGetContract(contractId: string): Promise<Contract | null> {
  try {
    return await platform.get<Contract>(
      `/contracts/${encodeURIComponent(contractId)}`,
    );
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

async function tryGetDocument(id?: string): Promise<DocumentRecord | null> {
  if (!id) return null;
  try {
    return await getDocumentRecord(id);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

/**
 * The directory enriches names for users who may draft contracts. Other users use the names
 * provided by Signing in the session or setup.
 */
async function peopleNames(
  contract: Contract | null,
): Promise<(userId: string) => string | undefined> {
  const lists = await Promise.allSettled([
    listPeople(),
    ...(contract?.supplierId ? [listPeople(contract.supplierId)] : []),
  ]);
  const names = new Map<string, string>();
  for (const list of lists)
    if (list.status === "fulfilled")
      for (const person of list.value.items)
        if (person.name.trim()) names.set(person.userId, person.name.trim());
  return (userId) => names.get(userId);
}

/**
 * The document of an agreed contract nobody uploaded a file for: the contract sample the drafter
 * previewed (`POST /contracts/samples`), with its "VỊ TRÍ KÝ nn" page, stored as the primary
 * document as CodeCash signed its generated contract. Signing's own generated summary lacks the
 * Vietnamese glyphs and the printed signing areas; it stays the fallback when the sample cannot
 * be drawn or stored.
 */
async function sampleDocument(
  contract: Contract,
  nameOf: (userId: string) => string | undefined,
): Promise<DocumentRecord> {
  const language = i18n.language?.startsWith("en") ? "en" : "vi";
  const pdf = await renderContractSample({
    ...contractSample(contract, nameOf),
    language,
  });
  const file = new File([pdf], `${contract.code}.pdf`, {
    type: "application/pdf",
  });
  return uploadPrimaryDocument(contract.id, file);
}

export async function getSigningConfig(
  contractId: string,
  existingDocumentId?: string,
  loadPreview = true,
  canReadDirectory = false,
): Promise<SigningScreenConfig> {
  let session: SigningSessionRecord | null = null;
  try {
    session = await getSigningSession(contractId);
  } catch (error) {
    if (errorCodeOf(error) !== "SIGNING_NOT_FOUND") {
      throw error;
    }
  }

  const contract = await tryGetContract(session?.contractId ?? contractId);
  const setup = session ? null : await getSigningSetup(contractId);
  // Existing sessions already hold the reviewed signer names.
  const nameOf =
    !session && canReadDirectory
      ? await peopleNames(contract)
      : () => undefined;
  let documentId =
    session?.documentId ?? existingDocumentId ?? setup?.documentId;
  if (!session && setup?.status !== "AGREED")
    throw new ApiError(409, "CONTRACT_NOT_AGREED", "");
  if (!documentId && loadPreview && setup?.status === "AGREED")
    documentId = (
      (contract &&
        (await sampleDocument(contract, nameOf).catch(() => null))) ??
      (await generateContractDocument(contractId))
    ).id;
  const document = await tryGetDocument(documentId);
  const previewPages = loadPreview ? await buildPreviewPages(documentId) : [];
  const looks = readStoredLooks(contractId);

  if (session) {
    const steps = mapSessionSteps(session, contract);
    const positions =
      document?.signaturePositions ?? session.signaturePositions;
    const mappedSlots = positionsToSlots(positions, steps, previewPages, looks);
    const valueVnd =
      contract?.valueVnd ?? session.contractSnapshot?.contract?.valueVnd ?? "0";

    return {
      contractCode: contract?.code ?? session.contractId,
      sessionId: session.id,
      sessionStatus: session.status,
      contractState: contract?.state,
      sourceContractMissing: !contract,
      documentId: session.documentId,
      documentSha256: session.documentSha256,
      documentFrozen: Boolean(document?.frozen ?? true),
      layoutVersion: contract?.version ?? 1,
      title:
        contract?.title ??
        session.contractSnapshot?.contract?.title ??
        setup?.title ??
        session.contractId,
      supplierName:
        contract?.supplierName ??
        session.contractSnapshot?.parties?.supplier?.name ??
        contract?.supplierId ??
        "",
      valueVnd,
      valueMillion: toMillionLabel(valueVnd),
      fileName: document?.name ?? `${contract?.code ?? contractId}.pdf`,
      pageCount: previewPages.length,
      digitalSignatureRequired: session.digitalSignatureRequired,
      origin: "APP",
      steps,
      slots: Object.keys(mappedSlots).length ? mappedSlots : {},
      previewPages,
      ruleSetId: contract?.ruleSetId ?? session.contractSnapshot?.ruleSet?.id,
      ruleSetVersion:
        contract?.ruleSetVersion ?? session.contractSnapshot?.ruleSet?.version,
      canStartSession: false,
    };
  }

  const buyerName = contract?.buyerName ?? contract?.organizationId ?? "";
  const supplierName = contract?.supplierName ?? contract?.supplierId ?? "";
  const rawSigners = setup?.signers ?? [];
  const steps: SignStepView[] = rawSigners.map((signer, index) => ({
    stepNo: signer.stepNo,
    party: signer.party,
    signerUserId: signer.signerUserId,
    signerName: nameOf(signer.signerUserId) ?? signer.signerName,
    signerTitle: "",
    signerRole: null,
    organizationId: signer.organizationId,
    organizationName: signer.party === "BUYER" ? buyerName : supplierName,
    isFinal: index === rawSigners.length - 1,
    status: "WAITING",
    signedAt: null,
    method: null,
  }));
  const mappedSlots = positionsToSlots(
    document?.signaturePositions,
    steps,
    previewPages,
    looks,
  );
  const valueVnd = contract?.valueVnd ?? "0";

  return {
    contractCode: contract?.code ?? contractId,
    contractState: setup?.status ?? contract?.state,
    documentId,
    documentSha256: document?.sha256,
    documentFrozen: Boolean(document?.frozen),
    layoutVersion: contract?.version ?? 1,
    title: setup?.title ?? contract?.title ?? contractId,
    supplierName,
    valueVnd,
    valueMillion: toMillionLabel(valueVnd),
    fileName: document?.name ?? `${contract?.code ?? contractId}.pdf`,
    pageCount: previewPages.length,
    digitalSignatureRequired: true,
    origin: "APP",
    steps,
    slots: Object.keys(mappedSlots).length ? mappedSlots : {},
    previewPages,
    ruleSetId: contract?.ruleSetId,
    ruleSetVersion: contract?.ruleSetVersion,
    canStartSession: (setup?.status ?? contract?.state) === "AGREED",
  };
}

export async function getSigningOverview(
  contractId: string,
  userId: string,
  loadPreview = true,
  canReadDirectory = false,
): Promise<SigningScreenOverview> {
  const config = await getSigningConfig(
    contractId,
    undefined,
    loadPreview,
    canReadDirectory,
  );
  const currentStep = config.steps.find((s) => s.status === "CURRENT") ?? null;
  const myStep =
    config.steps.find(
      (s) => s.signerUserId === userId && s.status !== "SIGNED",
    ) ??
    config.steps.find((s) => s.signerUserId === userId) ??
    null;

  return {
    ...config,
    simulated: true,
    currentStepNo:
      config.sourceContractMissing || config.sessionStatus !== "IN_PROGRESS"
        ? null
        : (currentStep?.stepNo ?? null),
    myStepNo: myStep?.stepNo ?? null,
    lastMethod: readLastMethod(),
    certificates: {},
    anySigned: config.steps.some((s) => s.status === "SIGNED"),
  };
}

export async function saveSignatureSlots(
  contractId: string,
  slots: SlotMap,
  existingDocumentId?: string,
  canReadDirectory = false,
): Promise<DocumentRecord> {
  const config = await getSigningConfig(
    contractId,
    existingDocumentId,
    true,
    canReadDirectory,
  );
  const documentId =
    existingDocumentId ??
    config.documentId ??
    (await generateContractDocument(contractId)).id;

  const positions: SignaturePositionDto[] = [];
  for (const step of config.steps) {
    const slot = slots[step.stepNo];
    if (!slot) continue;
    const pageHeight = config.previewPages.find(
      (page) => page.pageNo === slot.page,
    )?.height;
    if (!pageHeight) throw new ApiError(422, "INVALID_SIGNATURE_POSITIONS", "");
    positions.push({
      signerUserId: step.signerUserId,
      page: slot.page,
      x: Number((slot.x / PAGE_WIDTH).toFixed(4)),
      y: Number((slot.y / pageHeight).toFixed(4)),
      width: Number((slot.w / PAGE_WIDTH).toFixed(4)),
      height: Number((slot.h / pageHeight).toFixed(4)),
    });
  }

  writeStoredLooks(contractId, slots);
  return platform.put<DocumentRecord>(
    `/documents/${encodeURIComponent(documentId)}/signature-positions`,
    { positions },
  );
}

export function getDefaultSignatureSlots(config: SigningScreenConfig): SlotMap {
  return documentSlots(config.previewPages, config.steps.length);
}

export type SignStepOutcome =
  | { status: "SIGNED"; session: SigningSessionRecord }
  | {
      status: "PENDING_PROVIDER";
      requestId: string;
      transactionId?: string | null;
      stepNo: number;
    };

export async function signSigningStep(input: {
  sessionId: string;
  stepNo: number;
  method: SignMethod;
  documentSha256?: string;
  deviceApproval?: boolean;
  operationKey?: string;
}): Promise<SignStepOutcome> {
  writeLastMethod(input.method);
  return platform.request<SignStepOutcome>(
    `/signing-sessions/${encodeURIComponent(input.sessionId)}/steps/${input.stepNo}/sign`,
    {
      method: "POST",
      body: JSON.stringify({
        method: input.method,
        ...(input.documentSha256
          ? { documentSha256: input.documentSha256 }
          : {}),
        ...(input.deviceApproval !== undefined
          ? { deviceApproval: input.deviceApproval }
          : {}),
      }),
      headers: input.operationKey
        ? { "Idempotency-Key": input.operationKey }
        : idempotencyHeaders(),
    },
  );
}

export async function getStepChallenge(
  sessionId: string,
  stepNo: number,
  signal?: AbortSignal,
): Promise<DeviceChallengeResponse> {
  return platform.request<DeviceChallengeResponse>(
    `/signing-sessions/${encodeURIComponent(sessionId)}/steps/${stepNo}/challenge?view=status`,
    { signal, cache: "no-store" },
  );
}

export async function approveStepChallenge(
  sessionId: string,
  stepNo: number,
  input: {
    code?: string;
    transactionId?: string;
    decision: "APPROVE" | "REJECT";
  },
): Promise<{ status: "APPROVED" | "REJECTED" }> {
  return platform.post<{ status: "APPROVED" | "REJECTED" }>(
    `/signing-sessions/${encodeURIComponent(sessionId)}/steps/${stepNo}/challenge`,
    input,
  );
}

export const getDeviceChallenge = (
  id: string,
  step: number,
  signal?: AbortSignal,
) =>
  platform.request<DeviceChallengeResponse>(
    `/signing-sessions/${encodeURIComponent(id)}/steps/${step}/challenge`,
    { signal, cache: "no-store" },
  );
export const approveSigningDevice = approveStepChallenge;

export async function rejectSigningStep(
  sessionId: string,
  stepNo: number,
  reason: string,
): Promise<SigningSessionRecord> {
  return platform.request<SigningSessionRecord>(
    `/signing-sessions/${encodeURIComponent(sessionId)}/steps/${stepNo}/reject`,
    {
      method: "POST",
      body: JSON.stringify({ reason }),
      headers: idempotencyHeaders(),
    },
  );
}

export async function correctSigningSession(
  sessionId: string,
  documentId: string,
): Promise<SigningSessionRecord> {
  return platform.request<SigningSessionRecord>(
    `/signing-sessions/${encodeURIComponent(sessionId)}/correct`,
    {
      method: "POST",
      body: JSON.stringify({ documentId }),
      headers: idempotencyHeaders(),
    },
  );
}

/** Reads active remote challenge state for SigningMethodPage when awaiting a device. */
export async function getSigningRequest(
  sessionId: string,
  stepNo: number,
  signal?: AbortSignal,
): Promise<SigningRequest | null> {
  try {
    const session = await getSigningSession(sessionId, signal);
    let step = session.steps.find((s) => s.stepNo === stepNo);
    let challenge: DeviceChallengeResponse = { status: "SIGNED" };
    if (step?.status !== "SIGNED") {
      try {
        challenge = await getStepChallenge(session.id, stepNo, signal);
      } catch (error) {
        if (!(error instanceof ApiError && error.status === 404)) throw error;
        // Approval may have been reconciled between the session and challenge reads.
        const updated = await getSigningSession(session.id, signal);
        step = updated.steps.find((s) => s.stepNo === stepNo);
        if (step?.status !== "SIGNED") return null;
      }
    }
    const method = challenge.method ?? step?.method ?? readLastMethod();
    return {
      id: `${session.id}:${stepNo}`,
      contractCode:
        session.contractSnapshot?.contract?.code ?? session.contractId,
      stepNo,
      method,
      status:
        step?.status === "SIGNED"
          ? "COMPLETED"
          : challenge.status === "REJECTED"
            ? "REJECTED"
            : challenge.status === "EXPIRED"
              ? "EXPIRED"
              : "PENDING",
      code: "",
      deviceStatus: challenge.status,
      sentAt: new Date().toISOString(),
      expiresAt: challenge.expiresAt ?? "",
      autoConfirmAt: null,
      remote: true,
      channel: method === "USB_TOKEN" ? "USB_TOKEN" : "MOBILE_APP",
      transactionId: challenge.transactionId ?? null,
      hash: challenge.hash ?? session.documentSha256,
      failure: null,
    };
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export async function requestVerification(input: {
  signingSessionId?: string;
  documentId?: string;
  kind?: "SIGNATURE" | "CERTIFICATE" | "INVOICE" | "DOCUMENT";
}): Promise<VerificationJobRecord> {
  return platform.post<VerificationJobRecord>("/verifications", input);
}

export async function getVerificationJob(
  id: string,
): Promise<VerificationJobRecord> {
  return platform.get<VerificationJobRecord>(
    `/verifications/${encodeURIComponent(id)}`,
  );
}

export async function getVerification(
  idOrContractId: string,
  verificationId?: string,
  verifiedDocumentHash?: string,
  options: { inspectOnly?: boolean } = {},
): Promise<import("./types").SigningVerificationResult> {
  const session = await getSigningSession(idOrContractId);
  const contract = await tryGetContract(session.contractId);

  let job: VerificationJobRecord | null = null;
  let verificationError: unknown;
  if (
    !options.inspectOnly &&
    session.steps.some((step) => step.status === "SIGNED")
  ) {
    try {
      const created =
        verificationId &&
        (!verifiedDocumentHash ||
          verifiedDocumentHash === session.documentSha256)
          ? { id: verificationId }
          : await requestVerification({
              signingSessionId: session.id,
              documentId: session.documentId,
              kind: "SIGNATURE",
            });
      job = await getVerificationJob(created.id);
      if (
        (job.documentId && job.documentId !== session.documentId) ||
        (job.signingSessionId && job.signingSessionId !== session.id)
      ) {
        job = null;
        throw new ApiError(409, "DOCUMENT_HASH_MISMATCH", "");
      }
    } catch (error) {
      verificationError = error;
    }
  }

  const evidenceSigs = job?.evidence?.signatures ?? [];
  const signedSteps = session.steps.filter((s) => s.status === "SIGNED");
  const signatures: VerifiedSignature[] = signedSteps.map((step) => {
    const jobSig = evidenceSigs.find(
      (s) => s.stepNo === step.stepNo && s.signerUserId === step.signerUserId,
    );
    const cryptoValid = jobSig?.cryptoValid ?? false;
    const status =
      !jobSig || job?.status === "VERIFYING"
        ? "UNVERIFIED"
        : job?.status === "VERIFIED" &&
            cryptoValid &&
            job.evidence?.contentIntact &&
            job.evidence.certificateStatus !== "EXPIRED" &&
            job.evidence.certificateStatus !== "REVOKED"
          ? "VALID"
          : "INVALID";

    return {
      stepNo: step.stepNo,
      party: step.party,
      signerName: signerDisplayName(
        step,
        null,
        i18n.t("signing:btl.signerNameUnavailable"),
      ),
      signedAt: step.signedAt ?? "",
      method: step.method ?? "USB_TOKEN",
      certExpiryMonth: 0,
      certExpiryYear: 0,
      status,
      contentIntact: job?.evidence?.contentIntact ?? false,
      cryptoValid,
      certificateTrusted: false,
      proofBasis: "DOCUMENT_BYTES",
      keyFingerprint: step.proof?.keyFingerprint,
    };
  });

  return {
    verificationError,
    sessionStatus: session.status,
    documentSha256: session.documentSha256,
    verificationId: job?.id,
    verificationStatus: job?.status,
    certificateStatus: job?.evidence?.certificateStatus,
    contractCode: contract?.code ?? session.contractId,
    stepCount: session.steps.length,
    signatures,
    effectiveAt:
      contract?.state === "ACTIVE" ? (contract.activatedAt ?? null) : null,
    milestonesOpened:
      contract?.milestones?.length ??
      session.contractSnapshot?.milestones?.length ??
      0,
    origin: "APP",
  };
}

export async function publicVerifyHash(
  hash: string,
): Promise<PublicVerifyResponse> {
  return platform.get<PublicVerifyResponse>(
    `/public/verify?hash=${encodeURIComponent(hash.trim().toLowerCase())}`,
  );
}

/** Computes SHA-256 of the file in-browser and checks it against `GET /public/verify?hash=...`. */
export async function checkFile(file: File): Promise<FileCheckResult> {
  const buffer = await file.arrayBuffer();
  const header = new TextDecoder("latin1").decode(buffer.slice(0, 5));
  if (header !== "%PDF-") {
    return { outcome: "NOT_PDF", signatureCount: 0 };
  }
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  const sha256 = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  const verified = await publicVerifyHash(sha256);
  return {
    outcome: verified.status,
    signatureCount: verified.status === "VALID" ? undefined : 0,
    sha256,
    documentSha256: verified.documentSha256,
    contractId: verified.contractId,
    documentId: verified.documentId,
    sealedAt: verified.sealedAt,
    reason: verified.reason,
  };
}

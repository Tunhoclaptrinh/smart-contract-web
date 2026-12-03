import { ApiError } from "@scw/api-client";
import { getContract } from "@/features/contracts/api";
import { demoContractTitle } from "@/features/contracts/lib/demo-contract-title";
import {
  createSigningSession,
  generateSigningDocument,
  getSigningDocument,
  getSigningSession,
  getSigningSetup,
  saveSignaturePositions,
} from "../api";
import type { SigningSession, SigningStep } from "../transport";
import type {
  PdfPagePreview,
  SigningConfig,
  SigningOverview,
  SignStepView,
  SlotMap,
} from "../types";
import { openSigningPdf } from "../lib/pdf";
import { documentSlots } from "../lib/default-slots";

export const signingKeys = {
  sequence: (id: string, userId: string) => ["signing", "sequence", id, userId],
  config: (id: string) => ["signing", "config", id],
  overview: (id: string, userId: string) => ["signing", "overview", id, userId],
};

async function contractDetails(contractId: string, session?: SigningSession) {
  try {
    const contract = await getContract(contractId);
    return {
      ...contract,
      title: demoContractTitle(contract.title, contractId),
      sourceContractMissing: false,
    };
  } catch (error) {
    // Old imported sessions can outlive their source contract. Their authorized
    // signing record remains readable, but it must not enable further signing.
    if (!(error instanceof ApiError) || error.status !== 404 || !session)
      throw error;
    return {
      title: session.contractSnapshot?.contract?.title ?? contractId,
      valueVnd: session.contractSnapshot?.contract?.valueVnd,
      supplierId:
        session.contractSnapshot?.parties?.supplier?.name ??
        session.contractSnapshot?.parties?.supplier?.id ??
        "",
      state: undefined,
      activatedAt: null,
      sourceContractMissing: true,
    };
  }
}

function overviewFor(
  config: SigningConfig,
  session: SigningSession,
  userId: string,
): SigningOverview & { session: SigningSession } {
  return {
    ...config,
    session,
    simulated: true,
    currentStepNo:
      session.status === "IN_PROGRESS" && !config.sourceContractMissing
        ? (session.steps.find((step) => step.status === "CURRENT")?.stepNo ??
          null)
        : null,
    myStepNo:
      session.steps.find(
        (step) => step.signerUserId === userId && step.status !== "SIGNED",
      )?.stepNo ??
      session.steps.find((step) => step.signerUserId === userId)?.stepNo ??
      null,
    lastMethod:
      session.steps.find((step) => step.signerUserId === userId)?.method ??
      "USB_TOKEN",
    certificates: {},
    anySigned: session.steps.some((step) => step.status === "SIGNED"),
  };
}

/** The sequence remains usable even if the PDF preview cannot be loaded. */
export async function getSigningSequence(contractId: string, userId: string) {
  const session = await getSigningSession(contractId);
  const contract = await contractDetails(session.contractId, session);
  return overviewFor(
    {
      contractCode: session.contractId,
      title: contract.title,
      supplierName: contract.supplierId,
      valueVnd: contract.valueVnd,
      valueMillion: "",
      contractState: contract.state,
      effectiveAt: contract.activatedAt,
      sourceContractMissing: contract.sourceContractMissing,
      documentId: session.documentId,
      documentSha256: session.documentSha256,
      fileName: "",
      pageCount: 0,
      digitalSignatureRequired: session.digitalSignatureRequired,
      origin: "APP",
      steps: session.steps.map((step) => stepView(step, session.steps.length)),
      slots: {},
      previewPages: [],
    },
    session,
    userId,
  );
}

export function stepView(step: SigningStep, final: number): SignStepView {
  return {
    ...step,
    signerTitle: "",
    signerRole: null,
    isFinal: step.stepNo === final,
    organizationName: step.organizationId,
  };
}

/** Coordinates convert between the service's unit rectangle and CodeCash's 520-unit canvas. */
export function positionsToSlots(
  document: { signaturePositions?: SigningSession["signaturePositions"] },
  steps: SignStepView[],
  pages: PdfPagePreview[],
): SlotMap {
  return Object.fromEntries(
    steps.map((step) => {
      const p = document.signaturePositions?.find(
        (position) => position.signerUserId === step.signerUserId,
      );
      const height =
        pages.find((page) => page.pageNo === p?.page)?.height ?? 620;
      return [
        step.stepNo,
        p
          ? {
              page: p.page,
              x: p.x * 520,
              y: p.y * height,
              w: p.width * 520,
              h: p.height * height,
              look: "NAME_AND_TIME",
            }
          : null,
      ];
    }),
  );
}

async function configFor(
  contractId: string,
  documentId: string,
  steps: SignStepView[],
  required: boolean,
  session?: SigningSession,
): Promise<SigningConfig> {
  const [document, contract] = await Promise.all([
    getSigningDocument(documentId),
    contractDetails(contractId, session),
  ]);
  const pdf = await openSigningPdf(documentId);
  try {
    const previewPages: PdfPagePreview[] = [];
    for (let pageNo = 1; pageNo <= pdf.numPages; pageNo++) {
      const page = await pdf.getPage(pageNo);
      const view = page.getViewport({ scale: 1 });
      previewPages.push({
        pageNo,
        width: 520,
        height: (view.height * 520) / view.width,
        widthPt: view.width,
        heightPt: view.height,
        contentCheck: "MANUAL",
        heading: "ARTICLE_14",
        textLineCount: 0,
        hasSignatureBlock: false,
        blocks: [],
        blockedZones: [],
      });
    }
    return {
      contractCode: contractId,
      contractState: contract.state,
      sourceContractMissing: contract.sourceContractMissing,
      valueVnd: contract.valueVnd,
      documentId,
      documentFrozen: document.frozen || document.sealed,
      documentSha256: document.sha256,
      title: contract.title,
      supplierName: contract.supplierId,
      valueMillion: "",
      fileName: document.name,
      pageCount: pdf.numPages,
      digitalSignatureRequired: required,
      origin: "APP",
      steps,
      slots: positionsToSlots(document, steps, previewPages),
      previewPages,
    };
  } finally {
    await pdf.loadingTask.destroy();
  }
}

export async function getSigningConfig(
  contractId: string,
  documentIdOverride?: string,
) {
  const setup = await getSigningSetup(contractId);
  // Existing frozen sessions are read without generating or replacing their document.
  if (setup.status === "SIGNING" || setup.status === "ACTIVE") {
    const session = await getSigningSession(contractId);
    return configFor(
      contractId,
      session.documentId,
      session.steps.map((step) => stepView(step, session.steps.length)),
      session.digitalSignatureRequired,
      session,
    );
  }
  if (setup.status !== "AGREED")
    throw new ApiError(409, "CONTRACT_NOT_AGREED", "CONTRACT_NOT_AGREED");
  const documentId = documentIdOverride ?? setup.documentId;
  const document = documentId
    ? await getSigningDocument(documentId)
    : await generateSigningDocument(contractId);
  const steps = setup.signers.map((signer, index) =>
    stepView(
      {
        ...signer,
        stepNo: index + 1,
        status: index === 0 ? "CURRENT" : "WAITING",
        signedAt: null,
        method: null,
      },
      setup.signers.length,
    ),
  );
  return configFor(contractId, document.id, steps, true);
}

export async function getSigningOverview(
  contractId: string,
  userId: string,
): Promise<SigningOverview & { session: SigningSession }> {
  const session = await getSigningSession(contractId);
  const config = await configFor(
    session.contractId,
    session.documentId,
    session.steps.map((step) => stepView(step, session.steps.length)),
    session.digitalSignatureRequired,
    session,
  );
  return overviewFor(config, session, userId);
}

export async function getDefaultSignatureSlots(
  contractId: string,
  currentConfig?: SigningConfig,
): Promise<SlotMap> {
  const config = currentConfig ?? (await getSigningConfig(contractId));
  return documentSlots(config.previewPages, config.steps.length, config.steps);
}

export async function saveSignatureSlots(
  contractId: string,
  slots: SlotMap,
  revision?: { documentId?: string; documentSha256?: string; version?: number },
) {
  if (!revision?.documentId)
    throw new ApiError(409, "DOCUMENT_NOT_FOUND", "DOCUMENT_NOT_FOUND");
  const config = await getSigningConfig(contractId, revision.documentId);
  if (config.documentSha256 !== revision.documentSha256)
    throw new ApiError(409, "DOCUMENT_CHANGED", "DOCUMENT_CHANGED");
  if (!config.documentId)
    throw new ApiError(409, "DOCUMENT_NOT_FOUND", "DOCUMENT_NOT_FOUND");
  const positions = config.steps.flatMap((step) => {
    const slot = slots[step.stepNo];
    if (!slot) return [];
    const height = config.previewPages.find(
      (page) => page.pageNo === slot.page,
    )!.height!;
    return [
      {
        signerUserId: step.signerUserId,
        page: slot.page,
        x: slot.x / 520,
        y: slot.y / height,
        width: slot.w / 520,
        height: slot.h / height,
      },
    ];
  });
  await saveSignaturePositions(config.documentId, positions);
  return createSigningSession(contractId, config.documentId);
}

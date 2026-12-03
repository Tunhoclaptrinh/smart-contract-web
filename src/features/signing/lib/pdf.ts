import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import pdfModuleUrl from "pdfjs-dist/build/pdf.mjs?url";
import { downloadDocumentContent } from "../api";

export async function openSigningPdf(documentId: string, signal?: AbortSignal) {
  // Load the standalone renderer only when needed, outside the shared vendor bundle.
  const { getDocument, GlobalWorkerOptions } = (await import(
    /* @vite-ignore */ pdfModuleUrl
  )) as typeof import("pdfjs-dist");
  GlobalWorkerOptions.workerSrc = workerUrl;
  const blob = await downloadDocumentContent(documentId, signal);
  return getDocument({ data: new Uint8Array(await blob.arrayBuffer()) })
    .promise;
}

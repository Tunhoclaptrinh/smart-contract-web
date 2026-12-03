import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { downloadSigningDocument } from "../api";

GlobalWorkerOptions.workerSrc = workerUrl;

export async function openSigningPdf(documentId: string, signal?: AbortSignal) {
  const blob = await downloadSigningDocument(documentId, signal);
  return getDocument({ data: new Uint8Array(await blob.arrayBuffer()) })
    .promise;
}

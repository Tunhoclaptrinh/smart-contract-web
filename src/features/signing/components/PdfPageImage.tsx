import { useEffect } from "react";
import type { SigningConfig } from "../types";
import { DraftPageContent } from "./DraftPageContent";

/**
 * Document page surface rendered inside the 520-unit page box.
 * The backend stores raw PDF bytes (`GET /documents/:id/content`) without a server-side PNG
 * page rasterizer, so the page layout renders the structured contract sheet and signals readiness
 * immediately.
 */
export function PdfPageImage({
  config,
  page,
  onReady,
}: {
  contractId: string;
  documentId: string;
  page: number;
  config?: SigningConfig;
  onReady?: (ready: boolean) => void;
}) {
  useEffect(() => {
    onReady?.(true);
  }, [page, onReady]);

  return (
    <div
      data-testid="real-pdf-page"
      style={{
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%",
        pointerEvents: "none",
        userSelect: "none",
      }}
    >
      {config ? <DraftPageContent config={config} page={page} /> : null}
    </div>
  );
}

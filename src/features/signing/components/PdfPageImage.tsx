import { useEffect, useRef, useState } from "react";
import { Alert, Spin } from "antd";
import { useTranslation } from "react-i18next";
import { openSigningPdf } from "../lib/pdf";

/** Same PDF surface as CodeCash; the service supplies PDF bytes rather than raster endpoints. */
export function PdfPageImage({
  documentId,
  page,
  onReady,
}: {
  config?: import("../types").SigningConfig;
  contractId: string;
  documentId: string;
  page: number;
  onReady?: (ready: boolean) => void;
}) {
  const { t } = useTranslation("signing");
  const canvas = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  useEffect(() => {
    const abort = new AbortController();
    let active = true;
    let document: Awaited<ReturnType<typeof openSigningPdf>> | undefined;
    setState("loading");
    onReady?.(false);
    void (async () => {
      document = await openSigningPdf(documentId, abort.signal);
      if (!active) {
        await document.loadingTask.destroy();
        return;
      }
      const pdfPage = await document.getPage(page);
      if (!active || !canvas.current) return;
      const viewport = pdfPage.getViewport({ scale: 1.5 });
      canvas.current.width = viewport.width;
      canvas.current.height = viewport.height;
      await pdfPage.render({ canvas: canvas.current, viewport }).promise;
      if (active) {
        setState("ready");
        onReady?.(true);
      }
    })().catch(() => {
      if (active) {
        setState("error");
        onReady?.(false);
      }
    });
    return () => {
      active = false;
      abort.abort();
      void document?.loadingTask.destroy();
    };
  }, [documentId, page, onReady]);
  return (
    <>
      <canvas
        ref={canvas}
        role="img"
        aria-label={t("positions.pdfPage", { page })}
        data-testid="real-pdf-page"
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          pointerEvents: "none",
        }}
      />
      {state === "loading" ? (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "grid",
            placeItems: "center",
            background: "white",
          }}
        >
          <Spin />
        </div>
      ) : null}
      {state === "error" ? (
        <Alert
          type="error"
          showIcon
          title={t("positions.pdfError")}
          style={{ position: "absolute", inset: 16 }}
        />
      ) : null}
    </>
  );
}

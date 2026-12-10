import { vi } from "vitest";

// Browser integration covers PDF.js rendering; page tests keep the real API/geometry flow.
vi.mock("../lib/pdf", () => ({
  openSigningPdf: async () => ({
    numPages: 2,
    getPage: async () => ({
      getViewport: () => ({ width: 595.28, height: 841.89 }),
      getTextContent: async () => ({ items: [] }),
    }),
    loadingTask: { destroy: async () => undefined },
  }),
}));
vi.mock("../components/PdfPageImage", async () => {
  const React = await import("react");
  return {
    PdfPageImage: ({ onReady }: { onReady?: (ready: boolean) => void }) => {
      React.useEffect(() => {
        onReady?.(true);
      }, [onReady]);
      return React.createElement("div", { "data-testid": "real-pdf-page" });
    },
  };
});

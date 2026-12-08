import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithApp } from "@/test/render";

// pdf.js needs a worker and a canvas the test browser does not have: the loader is replaced, so the
// component's own states (reading, failed) are what is checked here.
const loadPdfjs = vi.fn();
vi.mock("../lib/pdf-text", async (actual) => ({
  ...(await actual<typeof import("../lib/pdf-text")>()),
  loadPdfjs: () => loadPdfjs(),
}));

const { PdfQuote } = await import("./PdfQuote");

const file = () =>
  new File([new Uint8Array([37, 80, 68, 70])], "hop-dong.pdf", {
    type: "application/pdf",
  });

describe("PdfQuote", () => {
  it("says it is reading the file while pdf.js opens it", () => {
    loadPdfjs.mockReturnValue(new Promise(() => undefined));
    renderWithApp(<PdfQuote file={file()} page={1} quote="Điều 4" />);
    expect(screen.getByText("Đang mở file…")).toBeInTheDocument();
  });

  it("says the file cannot be shown when it is not a readable PDF", async () => {
    loadPdfjs.mockRejectedValue(new Error("Invalid PDF structure"));
    renderWithApp(<PdfQuote file={file()} page={1} quote="Điều 4" />);
    expect(
      await screen.findByText("Không hiện được file PDF."),
    ).toBeInTheDocument();
  });
});

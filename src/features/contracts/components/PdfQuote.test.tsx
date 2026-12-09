import { beforeAll, describe, expect, it, vi } from "vitest";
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

/** A run of text as pdf.js places it: 12-point letters at (x, y) from the page's bottom left. */
const run = (str: string, x: number, y: number) => ({
  str,
  hasEOL: true,
  transform: [12, 0, 0, 12, x, y],
  width: str.length * 6,
});

/** The two pages of a contract, the penalty clause on the second. */
const PAGES = [
  [run("HỢP ĐỒNG CUNG CẤP THIẾT BỊ", 72, 760)],
  [
    run("Điều 4. Phạt chậm giao hàng", 72, 700),
    run("Bên bán chịu phạt 0,05% mỗi ngày chậm.", 72, 684),
  ],
];

const multiply = (a: number[], b: number[]) => [
  a[0] * b[0] + a[2] * b[1],
  a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3],
  a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4],
  a[1] * b[4] + a[3] * b[5] + a[5],
];

/** pdf.js as far as the component uses it: open, read a page's text, draw it. */
function fakePdfjs() {
  const read: number[] = [];
  const page = (number: number) => ({
    getTextContent: async () => {
      read.push(number);
      return { items: [{ type: "beginMarkedContent" }, ...PAGES[number - 1]] };
    },
    getViewport: ({ scale }: { scale: number }) => ({
      width: 600 * scale,
      height: 800 * scale,
      scale,
      transform: [scale, 0, 0, -scale, 0, 800 * scale],
    }),
    render: () => ({ promise: Promise.resolve(), cancel: () => undefined }),
  });
  const doc = { numPages: PAGES.length, getPage: async (n: number) => page(n) };
  return {
    read,
    pdfjs: {
      Util: { transform: multiply },
      getDocument: () => ({
        promise: Promise.resolve(doc),
        destroy: () => Promise.resolve(),
      }),
    },
  };
}

describe("PdfQuote on a readable file", () => {
  beforeAll(() => {
    // The test browser does not scroll; the component asks the frame to.
    Element.prototype.scrollTo = () => undefined;
  });

  it("marks the sentence on the page the suggestion names", async () => {
    const fake = fakePdfjs();
    loadPdfjs.mockResolvedValue(fake.pdfjs);
    renderWithApp(
      <PdfQuote file={file()} page={2} quote="phạt 0,05% mỗi ngày" />,
    );
    expect(await screen.findByText("Trong file · Trang 2")).toBeInTheDocument();
    expect(screen.getAllByTestId("pdf-quote-mark").length).toBeGreaterThan(0);
    expect(fake.read).toEqual([2]);
  });

  it("finds the page itself when the suggestion names none (the terms)", async () => {
    const fake = fakePdfjs();
    loadPdfjs.mockResolvedValue(fake.pdfjs);
    renderWithApp(<PdfQuote file={file()} quote="Điều 4. Phạt chậm" />);
    expect(await screen.findByText("Trong file · Trang 2")).toBeInTheDocument();
    expect(fake.read).toEqual([1, 2]);
    expect(screen.getAllByTestId("pdf-quote-mark").length).toBeGreaterThan(0);
  });

  it("shows the first page unmarked, with a note, when no page holds the sentence", async () => {
    const fake = fakePdfjs();
    loadPdfjs.mockResolvedValue(fake.pdfjs);
    renderWithApp(<PdfQuote file={file()} quote="Điều 9. Bảo hành" />);
    expect(await screen.findByText("Trong file · Trang 1")).toBeInTheDocument();
    expect(
      screen.getByText(/Không tìm thấy đúng câu này trên trang/),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("pdf-quote-mark")).toBeNull();
  });
});

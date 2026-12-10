import { describe, expect, it } from "vitest";
import { quoteRuns, textRuns } from "./pdf-text";

const RUNS = [
  { str: "Điều 4. Phương thức thanh toán", hasEOL: true },
  { str: "Lần thứ hai, sau khi Bên A phê duyệt hồ sơ thiết kế", hasEOL: true },
  { str: "chi tiết, Bên A thanh toán 160.000.000 đồng." },
  { str: " " },
  { str: "Lần thứ ba, Bên A thanh toán 35%." },
];

describe("quoteRuns", () => {
  it("finds a sentence that runs over two lines, ignoring case and spacing", () => {
    expect(
      quoteRuns(
        RUNS,
        "lần thứ hai, sau khi Bên A phê duyệt hồ sơ thiết kế   chi tiết, Bên A thanh toán 160.000.000 đồng.",
      ),
    ).toEqual([
      { run: 1, from: 0, to: 51, length: 51 },
      { run: 2, from: 0, to: 44, length: 44 },
    ]);
  });

  it("matches composed and decomposed Vietnamese letters alike", () => {
    expect(quoteRuns(RUNS, "Lần thứ ba".normalize("NFD"))).toEqual([
      { run: 4, from: 0, to: 10, length: 33 },
    ]);
  });

  it("marks only the part of a line the sentence covers", () => {
    expect(quoteRuns(RUNS, "Bên A thanh toán 160.000.000 đồng.")).toEqual([
      { run: 2, from: 10, to: 44, length: 44 },
    ]);
  });

  it("finds nothing for a sentence the page does not hold", () => {
    expect(quoteRuns(RUNS, "Lần thứ tư")).toEqual([]);
    expect(quoteRuns(RUNS, "   ")).toEqual([]);
  });
});

describe("textRuns", () => {
  it("keeps the runs of text and drops pdf.js' marked-content items", () => {
    const items = [
      { str: "Điều 1.", hasEOL: true, transform: [1, 0, 0, 1, 0, 0] },
      { type: "beginMarkedContent", id: "mc0" },
      { str: "Nội dung công việc" },
      { type: "endMarkedContent" },
    ];
    expect(textRuns(items).map((run) => run.str)).toEqual([
      "Điều 1.",
      "Nội dung công việc",
    ]);
  });

  it("returns nothing for a page without text (a scan)", () => {
    expect(textRuns([{ type: "beginMarkedContent" }])).toEqual([]);
  });
});

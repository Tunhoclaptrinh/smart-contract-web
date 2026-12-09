import type { PdfPagePreview, Rect } from "../types";
import { PAGE_WIDTH } from "./signature-layout";

/** One run of text as pdf.js reads it: `transform[4..5]` is its baseline origin in points. */
export interface PdfTextItem {
  str: string;
  transform: number[];
  width: number;
  height: number;
}

interface Line {
  text: string;
  x: number;
  top: number;
  right: number;
  bottom: number;
  baseline: number;
}

/** Runs on one baseline closer than this (points) are one line; farther apart, two columns. */
const SAME_BASELINE = 2;
const COLUMN_GAP = 24;

// Signature blocks read "ĐẠI DIỆN BÊN MUA / company / (Ký, ...) / VỊ TRÍ KÝ 01 / signer name".
// A company's own contract often names the parties "Bên A" (the buyer) and "Bên B".
const SIDE_LINE =
  /^(?:ĐẠI DIỆN|REPRESENTATIVE|FOR)\s.*?(BÊN MUA|NHÀ CUNG CẤP|BUYER|SUPPLIER|BÊN A|BÊN B|PARTY A|PARTY B)\s*$/;
const SIDES: Record<string, "BUYER" | "SUPPLIER"> = {
  "BÊN MUA": "BUYER",
  BUYER: "BUYER",
  "BÊN A": "BUYER",
  "PARTY A": "BUYER",
  "NHÀ CUNG CẤP": "SUPPLIER",
  SUPPLIER: "SUPPLIER",
  "BÊN B": "SUPPLIER",
  "PARTY B": "SUPPLIER",
};
const ANCHOR = /(?:VỊ TRÍ KÝ|SIGNING AREA)\s*0?([1-4])/;

const upper = (text: string) => text.normalize("NFC").toUpperCase().trim();

/** The text lines of a page, top to bottom, a line split where a wide gap separates columns. */
function linesOf(items: PdfTextItem[], heightPt: number): Line[] {
  const runs = items
    .filter((item) => item.str.trim())
    .map((item) => {
      const [, , , , x, baseline] = item.transform;
      const height = item.height || Math.abs(item.transform[3]) || 10;
      return { text: item.str, x, baseline, width: item.width, height };
    })
    .sort((a, b) => b.baseline - a.baseline || a.x - b.x);
  const lines: Line[] = [];
  for (const run of runs) {
    const last = lines[lines.length - 1];
    const top = heightPt - run.baseline - run.height;
    const bottom = heightPt - run.baseline + run.height * 0.25;
    if (
      last &&
      Math.abs(last.baseline - run.baseline) <= SAME_BASELINE &&
      run.x - last.right <= COLUMN_GAP
    ) {
      last.text += (run.x - last.right > 1 ? " " : "") + run.text;
      last.right = Math.max(last.right, run.x + run.width);
      last.top = Math.min(last.top, top);
      last.bottom = Math.max(last.bottom, bottom);
    } else {
      lines.push({
        text: run.text,
        x: run.x,
        top,
        right: run.x + run.width,
        bottom,
        baseline: run.baseline,
      });
    }
  }
  return lines.map((line) => ({
    ...line,
    text: line.text.replace(/\s+/g, " ").trim(),
  }));
}

/** The printed signer name and party of the anchor at `index`, when the block names them. */
function signerOf(lines: Line[], index: number) {
  for (let back = 1; back <= 6 && index - back >= 0; back++) {
    const side = SIDE_LINE.exec(upper(lines[index - back].text));
    if (side && index + 1 < lines.length)
      return { name: lines[index + 1].text, party: SIDES[side[1]] };
  }
  return null;
}

/** CodeCash's signing area under a printed label: 240 × 92 in the 520-wide page space. */
const AREA = { w: 240, h: 92 };
/** Space kept between the area and the printed lines around it, in points. */
const AREA_MARGIN = 4;

/**
 * The area of the label at `index`, in the 520-wide page space: the blank space a signer signs
 * in, from under the label down to the printed name (the next line), as wide as the block's lines
 * and never smaller than CodeCash's 240 × 92. A fixed 92 high box left the blank space above the
 * name outside the area, so a signature placed by hand in the middle of it was refused.
 */
function signingArea(lines: Line[], index: number, scale: number) {
  const label = lines[index];
  // The block's lines up to its "ĐẠI DIỆN …" heading; only the label when it has none.
  let block = [label];
  for (let back = 1; back <= 6 && index - back >= 0; back++)
    if (SIDE_LINE.test(upper(lines[index - back].text))) {
      block = lines.slice(index - back, index + 1);
      break;
    }
  const left = Math.min(...block.map((line) => line.x));
  const right = Math.max(...block.map((line) => line.right));
  const top = label.bottom + AREA_MARGIN;
  const below = lines.slice(index + 1).find((line) => line.top >= top);
  const height = below ? below.top - AREA_MARGIN - top : 0;
  return {
    x: left * scale,
    y: top * scale,
    w: Math.max(AREA.w, (right - left) * scale),
    h: Math.max(AREA.h, height * scale),
  };
}

/** Lines of one column: they overlap a block's width (with a little slack). */
const sameColumn = (a: Line, b: Line) =>
  b.x < a.right + 20 && b.right > a.x - 20;
/** A blank space this tall (points) between two lines of a block leaves room to sign. */
const SIGNING_GAP = 30;

/**
 * The signing areas of a page that prints no "VỊ TRÍ KÝ nn" (a contract the company drafted
 * itself): each "ĐẠI DIỆN …" heading opens a block, its lines run on while they sit close under
 * one another, and the blank space from the last of them down to the next line of the column (the
 * printed name) is where that party signs. Turns follow the page's reading order, so "Bên A" on
 * the left signs before "Bên B" on the right.
 */
function headingAreas(lines: Line[], scale: number) {
  const areas: (Omit<
    NonNullable<PdfPagePreview["anchors"]>[number],
    "stepNo"
  > & {
    top: number;
    left: number;
  })[] = [];
  lines.forEach((heading, index) => {
    const side = SIDE_LINE.exec(upper(heading.text));
    if (!side) return;
    const column = lines
      .slice(index + 1)
      .filter((line) => line.top >= heading.top && sameColumn(heading, line));
    let label = heading;
    let name: Line | undefined;
    for (const line of column) {
      if (line.top - label.bottom < SIGNING_GAP) {
        label = line;
        continue;
      }
      name = line;
      break;
    }
    if (!name) return;
    const block = [heading, ...column.slice(0, column.indexOf(name)), name];
    const left = Math.min(...block.map((line) => line.x));
    const right = Math.max(...block.map((line) => line.right));
    const top = label.bottom + AREA_MARGIN;
    areas.push({
      x: left * scale,
      y: top * scale,
      w: Math.max(AREA.w, (right - left) * scale),
      // The blank space itself: a company's own page leaves what room it leaves above the name.
      h: (name.top - AREA_MARGIN - top) * scale,
      signerName: name.text,
      party: SIDES[side[1]],
      top: heading.top,
      left: heading.x,
    });
  });
  return areas;
}

/**
 * The geometry of one page as CodeCash's `pdf_geometry.py` read it from Poppler: every text line
 * is a zone a signature must not cover, and each printed "VỊ TRÍ KÝ nn" is the area of turn nn,
 * named after the signer printed under it. A page without text needs checking by hand (MANUAL).
 */
export function pageGeometry(
  pageNo: number,
  widthPt: number,
  heightPt: number,
  items: PdfTextItem[],
): PdfPagePreview {
  const scale = PAGE_WIDTH / widthPt;
  const lines = linesOf(items, heightPt);
  const blockedZones: Rect[] = [];
  const anchors: NonNullable<PdfPagePreview["anchors"]> = [];
  lines.forEach((line, index) => {
    const box = {
      x: line.x * scale,
      y: line.top * scale,
      w: (line.right - line.x) * scale,
      h: (line.bottom - line.top) * scale,
    };
    blockedZones.push(box);
    const match = ANCHOR.exec(upper(line.text));
    if (!match) return;
    const signer = signerOf(lines, index);
    anchors.push({
      stepNo: Number(match[1]),
      ...signingArea(lines, index, scale),
      ...(signer?.name && signer.party
        ? { signerName: signer.name, party: signer.party }
        : {}),
    });
  });
  // No printed anchor: the "ĐẠI DIỆN …" blocks of a company's own contract name the areas.
  if (!anchors.length)
    headingAreas(lines, scale)
      .sort((a, b) => a.top - b.top || a.left - b.left)
      .forEach(({ top: _top, left: _left, ...area }, at) =>
        anchors.push({ stepNo: at + 1, ...area }),
      );
  return {
    pageNo,
    width: PAGE_WIDTH,
    height: Math.round(heightPt * scale * 1000) / 1000,
    widthPt,
    heightPt,
    contentCheck: blockedZones.length ? "TEXT" : "MANUAL",
    anchors,
    heading: "ARTICLE_14",
    textLineCount: 0,
    hasSignatureBlock: anchors.length > 0,
    blocks: [],
    blockedZones,
  };
}

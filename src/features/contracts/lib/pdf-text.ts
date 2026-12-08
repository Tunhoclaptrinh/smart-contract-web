import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import pdfModuleUrl from "pdfjs-dist/build/pdf.mjs?url";
import type { PageText } from "../types";

/** The most pages sent to the service (`POST /contracts/milestone-suggestions` takes 60). */
export const MAX_PAGES = 60;
const MAX_PAGE_TEXT = 20000;

/** A run of text pdf.js found on a page: its string, and whether a line ends after it. */
export interface TextRun {
  str: string;
  hasEOL?: boolean;
}

/** pdf.js, loaded only when needed, outside the shared vendor bundle. */
export async function loadPdfjs() {
  const pdfjs = (await import(
    /* @vite-ignore */ pdfModuleUrl
  )) as typeof import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  return pdfjs;
}

/** The runs of text on a page, as `getTextContent` gives them (marked content left out). */
export const textRuns = <T>(items: (T | object)[]) =>
  items.filter((item): item is T & TextRun => "str" in (item as object));

/** A page's text as the service receives it: runs joined, a line break where a line ends. */
const pageText = (runs: TextRun[]) =>
  runs
    .map((run) => run.str + (run.hasEOL ? "\n" : ""))
    .join("")
    .trim()
    .slice(0, MAX_PAGE_TEXT);

/**
 * The text the PDF already holds, page by page, as pdf.js reads it (the way the signing page finds
 * its "VỊ TRÍ KÝ" labels): no OCR, so a scanned file yields pages without text.
 */
export async function readPdfText(file: File): Promise<PageText[]> {
  const { getDocument } = await loadPdfjs();
  const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    const pdf = await task.promise;
    const pages: PageText[] = [];
    for (let page = 1; page <= Math.min(pdf.numPages, MAX_PAGES); page++) {
      const content = await (await pdf.getPage(page)).getTextContent();
      const text = pageText(textRuns(content.items));
      if (text) pages.push({ page, text });
    }
    return pages;
  } finally {
    // Frees the worker and the document once read.
    void task.destroy();
  }
}

/** The part of a run a quote covers: characters `from` to `to` of its composed text. */
export interface RunPart {
  run: number;
  from: number;
  to: number;
  length: number;
}

/**
 * The parts of a page's runs that hold a quote, compared as the service checks quotes: one form
 * of each letter, case and spacing ignored, a sentence running over lines included. Empty when the
 * page does not hold it.
 */
export function quoteRuns(runs: TextRun[], quote: string): RunPart[] {
  let flat = "";
  // For each character of `flat`: its run and its place in the run's composed text.
  const owner: { run: number; at: number }[] = [];
  const add = (char: string, run: number, at: number) => {
    if (/\s/.test(char)) {
      if (flat && !flat.endsWith(" ")) {
        flat += " ";
        owner.push({ run, at });
      }
      return;
    }
    for (const lower of char.toLowerCase()) {
      flat += lower;
      owner.push({ run, at });
    }
  };
  const texts = runs.map((run) => run.str.normalize("NFC"));
  texts.forEach((text, index) => {
    [...text].forEach((char, at) => add(char, index, at));
    if (runs[index].hasEOL) add("\n", index, [...text].length);
  });
  const wanted = quote
    .normalize("NFC")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
  const at = wanted ? flat.indexOf(wanted) : -1;
  if (at < 0) return [];
  const parts = new Map<number, RunPart>();
  for (const { run, at: place } of owner.slice(at, at + wanted.length)) {
    const length = [...texts[run]].length;
    if (place >= length || !texts[run].trim()) continue;
    const part = parts.get(run);
    if (part) part.to = Math.max(part.to, place + 1);
    else parts.set(run, { run, from: place, to: place + 1, length });
  }
  return [...parts.values()];
}

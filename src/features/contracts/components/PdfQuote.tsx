import "../registerLocales";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Spin, Typography } from "antd";
import {
  loadPdfjs,
  MAX_PAGES,
  quoteRuns,
  textRuns,
  type RunPart,
  type TextRun,
} from "../lib/pdf-text";
import styles from "./ReadReview.module.css";

/** The page fills the frame's width: whole lines, at a reading size beside the items. */
const ZOOM = 1;
/** The backdrop around the sheet. */
const PAD = 16;

type Pdf = Awaited<
  ReturnType<Awaited<ReturnType<typeof loadPdfjs>>["getDocument"]>["promise"]
>;
interface Mark {
  left: number;
  top: number;
  width: number;
  height: number;
}
type View =
  | { state: "loading" }
  | { state: "error" }
  | { state: "ready"; page: number; found: boolean };

/** Run with the position pdf.js gives it on the page (its `transform` and `width`). */
type PlacedRun = TextRun & { transform: number[]; width: number };

/**
 * One page of the contract file, drawn with pdf.js, with the sentence a suggestion came from marked
 * and scrolled into view: the drafter checks the reading against the file itself. Without a page
 * (the terms), the first page holding the sentence is shown. A sentence the page does not hold
 * leaves the page unmarked, with a note to read it whole.
 */
export function PdfQuote({
  file,
  page,
  quote,
}: {
  file: File;
  page?: number | null;
  quote?: string | null;
}) {
  const { t } = useTranslation("contracts");
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [pdf, setPdf] = useState<{
    pdfjs: Awaited<ReturnType<typeof loadPdfjs>>;
    doc: Pdf;
  } | null>(null);
  const [view, setView] = useState<View>({ state: "loading" });
  const [marks, setMarks] = useState<Mark[]>([]);

  // The file is opened once while it is shown.
  useEffect(() => {
    let active = true;
    let destroy: (() => Promise<void>) | undefined;
    setPdf(null);
    setView({ state: "loading" });
    void (async () => {
      const pdfjs = await loadPdfjs();
      const data = new Uint8Array(await file.arrayBuffer());
      // Closed or given another file while loading: open nothing.
      if (!active) return;
      const task = pdfjs.getDocument({ data });
      destroy = () => task.destroy();
      const doc = await task.promise;
      if (active) setPdf({ pdfjs, doc });
    })().catch(() => active && setView({ state: "error" }));
    return () => {
      active = false;
      void destroy?.();
    };
  }, [file]);

  // The page holding the sentence, drawn to the frame's width, with the sentence's runs marked.
  useEffect(() => {
    if (!pdf || !canvas.current || !frame.current) return;
    let active = true;
    let cancel: (() => void) | undefined;
    // The last page's marks go with it: none over the next page while it draws.
    setMarks([]);
    setView({ state: "loading" });
    void (async () => {
      const runsOf = async (number: number) =>
        textRuns<PlacedRun>(
          (await (await pdf.doc.getPage(number)).getTextContent()).items,
        );
      let number = page && page <= pdf.doc.numPages ? page : 0;
      let hits: RunPart[] = [];
      let runs: PlacedRun[] = [];
      if (number) {
        runs = await runsOf(number);
        hits = quote ? quoteRuns(runs, quote) : [];
      } else {
        for (let at = 1; at <= Math.min(pdf.doc.numPages, MAX_PAGES); at++) {
          runs = await runsOf(at);
          hits = quote ? quoteRuns(runs, quote) : [];
          if (hits.length) {
            number = at;
            break;
          }
        }
        if (!number) {
          number = 1;
          runs = await runsOf(1);
        }
      }
      const pdfPage = await pdf.doc.getPage(number);
      if (!active || !canvas.current || !frame.current) return;
      // The sheet sits inside the backdrop's padding.
      const width = ((frame.current.clientWidth || 420) - 2 * PAD) * ZOOM;
      const viewport = pdfPage.getViewport({
        scale: width / pdfPage.getViewport({ scale: 1 }).width,
      });
      // Drawn at the screen's pixel density, shown at the frame's width.
      const ratio = window.devicePixelRatio || 1;
      canvas.current.width = Math.floor(viewport.width * ratio);
      canvas.current.height = Math.floor(viewport.height * ratio);
      canvas.current.style.width = `${viewport.width}px`;
      canvas.current.style.height = `${viewport.height}px`;
      const render = pdfPage.render({
        canvas: canvas.current,
        viewport,
        transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0],
      });
      cancel = () => render.cancel();
      await render.promise;
      if (!active) return;
      const placed = hits.map((part) => {
        const run = runs[part.run];
        const [, , c, d, x, y] = pdf.pdfjs.Util.transform(
          viewport.transform,
          run.transform,
        );
        const height = Math.hypot(c, d);
        // Letters are taken as equally wide: close enough to mark part of a line.
        const full = run.width * viewport.scale;
        const from = (full * part.from) / part.length;
        return {
          left: x + from - 2,
          top: y - height - 2,
          width: (full * (part.to - part.from)) / part.length + 4,
          height: height + 5,
        };
      });
      setMarks(placed);
      setView({ state: "ready", page: number, found: placed.length > 0 });
      if (placed.length)
        frame.current.scrollTo({
          top: Math.max(0, Math.min(...placed.map((m) => m.top)) + PAD - 80),
          left: 0,
          behavior: "smooth",
        });
    })().catch((error: unknown) => {
      if (
        active &&
        (error as { name?: string })?.name !== "RenderingCancelledException"
      )
        setView({ state: "error" });
    });
    return () => {
      active = false;
      cancel?.();
    };
  }, [pdf, page, quote]);

  return (
    <div
      style={{ display: "flex", flexDirection: "column", gap: 8, minWidth: 0 }}
      data-testid="pdf-quote"
    >
      <Typography.Text type="secondary">
        {view.state === "ready"
          ? t("draft.suggest.inFile", { page: view.page })
          : t("draft.suggest.inFileLoading")}
      </Typography.Text>
      {view.state === "ready" && quote && !view.found ? (
        <Alert type="warning" showIcon title={t("draft.suggest.notMarked")} />
      ) : null}
      {view.state === "error" ? (
        <Alert type="error" showIcon title={t("draft.suggest.pdfError")} />
      ) : null}
      <div
        ref={frame}
        style={{
          position: "relative",
          height: "min(58dvh, 620px)",
          overflow: "auto",
          border: "1px solid var(--color-border)",
          borderRadius: "var(--radius-md)",
          background: "var(--color-border)",
        }}
      >
        <div
          className={styles.sheet}
          style={{
            position: "relative",
            width: "fit-content",
            margin: PAD,
            background: "#fff",
          }}
        >
          <canvas
            ref={canvas}
            role="img"
            aria-label={t("draft.suggest.pageImage", {
              page: view.state === "ready" ? view.page : (page ?? 1),
            })}
            style={{ display: "block" }}
          />
          {marks.map((mark, index) => (
            <span
              key={index}
              data-testid="pdf-quote-mark"
              style={{
                position: "absolute",
                ...Object.fromEntries(
                  Object.entries(mark).map(([key, value]) => [
                    key,
                    `${value}px`,
                  ]),
                ),
                background: "rgba(250, 204, 21, 0.38)",
                outline: "1px solid var(--color-warning-icon)",
                borderRadius: 2,
                pointerEvents: "none",
              }}
            />
          ))}
        </div>
        {view.state === "loading" ? (
          <Spin style={{ position: "absolute", top: 24, left: 0, right: 0 }} />
        ) : null}
      </div>
    </div>
  );
}

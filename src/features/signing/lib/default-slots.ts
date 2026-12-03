import type { PdfPagePreview, SlotMap } from "../types";

export const rectanglesOverlap = (
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** The server validates the exact same page geometry as the image shown to the signer. */
type SignerIdentity = { stepNo: number; signerName: string; party: string };
const normalizedName = (name: string) =>
  name.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
export function signerAnchors(pages: PdfPagePreview[], signer: SignerIdentity) {
  return pages.flatMap((page) =>
    (page.anchors ?? [])
      .filter(
        (anchor) =>
          anchor.signerName &&
          normalizedName(anchor.signerName) ===
            normalizedName(signer.signerName) &&
          anchor.party === signer.party,
      )
      .map((anchor) => ({ ...anchor, page: page.pageNo })),
  );
}

export function assertSlots(
  slots: SlotMap,
  pages: PdfPagePreview[],
  count: number,
  required = false,
  signers?: SignerIdentity[],
) {
  const printed = pages
    .flatMap((page) => page.anchors ?? [])
    .filter((anchor) => anchor.signerName);
  if (
    signers &&
    printed.length &&
    (required || Object.values(slots).some(Boolean)) &&
    (printed.length !== signers.length ||
      printed.some(
        (anchor) =>
          !signers.some(
            (signer) =>
              normalizedName(signer.signerName) ===
                normalizedName(anchor.signerName!) &&
              signer.party === anchor.party,
          ),
      ))
  )
    throw new Error("SIGNER_DOCUMENT_MISMATCH");
  const assigned: NonNullable<SlotMap[number]>[] = [];
  for (let step = 1; step <= count; step++) {
    const slot = slots[step];
    const identity = signers?.find((signer) => signer.stepNo === step);
    const hasNamedAreas = pages.some((page) =>
      page.anchors?.some((anchor) => anchor.signerName),
    );
    const areas =
      identity && hasNamedAreas ? signerAnchors(pages, identity) : undefined;
    if (areas && !areas.length && (slot || required))
      throw new Error("SIGNER_DOCUMENT_MISMATCH");
    if (
      slot &&
      areas &&
      !areas.some(
        (area) =>
          area.page === slot.page &&
          slot.x >= area.x - 1 &&
          slot.y >= area.y - 1 &&
          slot.x + slot.w <= area.x + (area.w ?? 240) + 1 &&
          slot.y + slot.h <= area.y + (area.h ?? 92) + 1,
      )
    )
      throw new Error("SLOT_WRONG_SIGNER_AREA");
    if (!slot) {
      if (required) throw new Error("SLOT_REQUIRED");
      continue;
    }
    const page = pages.find((p) => p.pageNo === slot.page);
    if (
      !page ||
      !Number.isInteger(slot.page) ||
      [slot.x, slot.y, slot.w, slot.h].some((v) => !Number.isFinite(v)) ||
      slot.x < 0 ||
      slot.y < 0 ||
      slot.w < 80 ||
      slot.h < 40 ||
      slot.x + slot.w > (page.width ?? 520) + 0.01 ||
      slot.y + slot.h > (page.height ?? 620) + 0.01
    )
      throw new Error("SLOT_OUT_OF_BOUNDS");
    if (page.blockedZones.some((zone) => rectanglesOverlap(slot, zone)))
      throw new Error("SLOT_OVER_TEXT");
    if (
      assigned.some(
        (other) => other.page === slot.page && rectanglesOverlap(slot, other),
      )
    )
      throw new Error("SLOT_OVERLAP");
    assigned.push(slot);
  }
}

/** Printed anchors first; otherwise find free rectangles. Suggestions always need review. */
export function documentSlots(
  pages: PdfPagePreview[],
  count: number,
  signers?: SignerIdentity[],
): SlotMap {
  const result: SlotMap = {};
  for (let step = 1; step <= count; step++) {
    result[step] = null;
    const identity = signers?.find((signer) => signer.stepNo === step);
    const hasNamedAreas = pages.some((page) =>
      page.anchors?.some((anchor) => anchor.signerName),
    );
    const matches =
      identity && hasNamedAreas ? signerAnchors(pages, identity) : undefined;
    if (matches && !matches.length) continue;
    const anchored = pages.filter((page) =>
      matches
        ? matches.some((area) => area.page === page.pageNo)
        : page.anchors?.some((anchor) => anchor.stepNo === step),
    );
    const candidates = (
      anchored.length ? anchored : [...pages].reverse()
    ).flatMap((page) => {
      const anchor = matches
        ? matches.find((area) => area.page === page.pageNo)
        : page.anchors?.find((a) => a.stepNo === step);
      const points = anchor
        ? [{ x: anchor.x, y: anchor.y }]
        : Array.from({ length: 10 }, (_, i) => ({
            x: i % 2 ? 270 : 36,
            y: (page.height ?? 620) - 140 - Math.floor(i / 2) * 115,
          }));
      return points.map((point) => ({
        page: page.pageNo,
        ...point,
        w: 190,
        h: 72,
        look: "NAME_AND_TIME" as const,
      }));
    });
    for (const candidate of candidates) {
      try {
        assertSlots(
          { ...result, [step]: candidate },
          pages,
          count,
          false,
          signers,
        );
        result[step] = candidate;
        break;
      } catch {
        /* Try another blank area. */
      }
    }
  }
  return result;
}

import type { SignatureSlot, SigningConfig, SignStepView } from "../types";

const normalized = (name: string) =>
  name.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();

export function printedAreas(config: SigningConfig, step: SignStepView) {
  return config.previewPages.flatMap((page) =>
    (page.anchors ?? [])
      .filter(
        (anchor) =>
          anchor.signerName &&
          normalized(anchor.signerName) === normalized(step.signerName) &&
          anchor.party === step.party,
      )
      .map((anchor) => ({ ...anchor, page: page.pageNo })),
  );
}

export function wrongSignerArea(
  config: SigningConfig,
  step: SignStepView,
  slot?: SignatureSlot | null,
) {
  if (
    !config.previewPages.some((page) =>
      page.anchors?.some((anchor) => anchor.signerName),
    )
  )
    return false;
  const areas = printedAreas(config, step);
  return (
    !areas.length ||
    (!!slot &&
      !areas.some(
        (area) =>
          area.page === slot.page &&
          slot.x >= area.x - 1 &&
          slot.y >= area.y - 1 &&
          slot.x + slot.w <= area.x + (area.w ?? 240) + 1 &&
          slot.y + slot.h <= area.y + (area.h ?? 92) + 1,
      ))
  );
}

/** How far (page units) from a printed signing area a placed box is still taken as meant for it. */
export const SNAP_DISTANCE = 48;

type Area = { page: number; x: number; y: number; w?: number; h?: number };
type PlacedBox = { page: number; x: number; y: number; w: number; h: number };

/**
 * A box placed by hand near one of the signer's printed areas, moved (and shrunk when the area is
 * smaller) to lie inside it; far from every area it stays where it was put. The blank space of a
 * printed signature block is only a little taller than a box, so hitting it exactly by hand is
 * hard and a box a few points off was refused (SLOT_WRONG_SIGNER_AREA, SLOT_OVER_TEXT).
 */
export function snapIntoArea<T extends PlacedBox>(
  box: T,
  areas: Area[],
  distance = SNAP_DISTANCE,
): T {
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  const gap = (area: Area) => {
    const w = area.w ?? 240;
    const h = area.h ?? 92;
    const dx = Math.max(area.x - cx, 0, cx - (area.x + w));
    const dy = Math.max(area.y - cy, 0, cy - (area.y + h));
    return Math.hypot(dx, dy);
  };
  const near = areas
    .filter((area) => area.page === box.page && gap(area) <= distance)
    .sort((a, b) => gap(a) - gap(b))[0];
  if (!near) return box;
  const aw = near.w ?? 240;
  const ah = near.h ?? 92;
  const w = Math.min(box.w, aw);
  const h = Math.min(box.h, ah);
  const clamp = (value: number, low: number, high: number) =>
    Math.min(Math.max(value, low), high);
  return {
    ...box,
    w,
    h,
    x: clamp(box.x, near.x, near.x + aw - w),
    y: clamp(box.y, near.y, near.y + ah - h),
  };
}

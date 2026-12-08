import { describe, expect, it } from "vitest";
import { snapIntoArea } from "./signer-placement";

const area = { page: 4, x: 74, y: 238, w: 240, h: 93 };

describe("snapIntoArea", () => {
  it("moves a box placed a little off into the signer's area", () => {
    // Clicked a few points high: the box would cover the line above the area.
    const box = { page: 4, x: 120, y: 220, w: 190, h: 72 };
    expect(snapIntoArea(box, [area])).toEqual({ ...box, y: 238 });
    // And a few points low, over the printed name.
    const low = snapIntoArea({ ...box, y: 280 }, [area]);
    expect(low.y + low.h).toBe(area.y + area.h);
  });

  it("keeps a box that already lies inside, and one far from every area", () => {
    const inside = { page: 4, x: 100, y: 245, w: 190, h: 72 };
    expect(snapIntoArea(inside, [area])).toEqual(inside);
    const far = { page: 4, x: 300, y: 600, w: 190, h: 72 };
    expect(snapIntoArea(far, [area])).toEqual(far);
    const otherPage = { ...inside, page: 3 };
    expect(snapIntoArea(otherPage, [area])).toEqual(otherPage);
  });

  it("shrinks a box larger than the area and picks the nearest area", () => {
    const big = { page: 4, x: 60, y: 230, w: 300, h: 120 };
    const snapped = snapIntoArea(big, [area]);
    expect(snapped).toMatchObject({ x: 74, y: 238, w: 240, h: 93 });
    const second = { page: 4, x: 400, y: 238, w: 240, h: 93 };
    const near = snapIntoArea({ page: 4, x: 380, y: 250, w: 190, h: 72 }, [
      area,
      second,
    ]);
    expect(near.x).toBe(400);
  });
});

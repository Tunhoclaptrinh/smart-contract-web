import { describe, expect, it } from "vitest";
import { pageGeometry, type PdfTextItem } from "./pdf-geometry";

const A4 = { width: 595.28, height: 841.89 };
/** A run of text whose baseline sits `top` points below the top of an A4 page. */
const run = (
  str: string,
  x: number,
  top: number,
  width = 120,
): PdfTextItem => ({
  str,
  transform: [12, 0, 0, 12, x, A4.height - top],
  width,
  height: 12,
});

describe("pageGeometry", () => {
  it("names each printed signing area after the signer under it", () => {
    const page = pageGeometry(4, A4.width, A4.height, [
      run("ĐẠI DIỆN BÊN MUA", 200, 300),
      run("Nova An Business JSC", 200, 316),
      run("(Ký, ghi rõ họ tên và đóng dấu)", 190, 332),
      run("VỊ TRÍ KÝ 01", 160, 348, 60),
      run("Nguyễn Văn An", 210, 460),
      run("ĐẠI DIỆN NHÀ CUNG CẤP", 330, 500),
      run("Phú Minh Technology JSC", 330, 516),
      run("(Ký, ghi rõ họ tên và đóng dấu)", 330, 532),
      run("VỊ TRÍ KÝ 02", 300, 548, 60),
      run("Vũ Thanh Hà", 340, 660),
    ]);
    expect(page.contentCheck).toBe("TEXT");
    expect(page.hasSignatureBlock).toBe(true);
    expect(
      page.anchors?.map(({ stepNo, signerName, party }) => ({
        stepNo,
        signerName,
        party,
      })),
    ).toEqual([
      { stepNo: 1, signerName: "Nguyễn Văn An", party: "BUYER" },
      { stepNo: 2, signerName: "Vũ Thanh Hà", party: "SUPPLIER" },
    ]);
    // The area starts under the printed label, in the 520-wide page space.
    const [first] = page.anchors!;
    expect(first.x).toBeCloseTo((160 * 520) / A4.width, 1);
    expect(first.y).toBeGreaterThan((348 * 520) / A4.width);
    expect(page.width).toBe(520);
  });

  it("makes the area the blank space down to the printed name", () => {
    const page = pageGeometry(4, A4.width, A4.height, [
      run("ĐẠI DIỆN BÊN MUA", 161, 221),
      run("Nova An Business JSC", 164, 237),
      run("(Ký, ghi rõ họ tên và đóng dấu)", 153, 252, 139),
      run("VỊ TRÍ KÝ 01", 85, 268, 65),
      run("Nguyễn Văn An", 199, 399, 60),
    ]);
    const [area] = page.anchors!;
    const scale = 520 / A4.width;
    // From under the label to above the name: the whole blank space, not a fixed 92.
    expect(area.y).toBeGreaterThan(268 * scale);
    expect(area.y + area.h!).toBeLessThan((399 - 12) * scale);
    expect(area.h).toBeGreaterThan(92);
    // As wide as the block, from the label's margin; at least CodeCash's 240.
    expect(area.x).toBeCloseTo(85 * scale, 1);
    expect(area.w).toBeGreaterThanOrEqual(240);
    // A signature placed in the middle of the space lies inside the area and on no text.
    const slot = { x: 140, y: area.y + 20, w: 190, h: 72 };
    expect(slot.y + slot.h).toBeLessThanOrEqual(area.y + area.h!);
    expect(
      page.blockedZones.some(
        (zone) =>
          slot.x < zone.x + zone.w &&
          zone.x < slot.x + slot.w &&
          slot.y < zone.y + zone.h &&
          zone.y < slot.y + slot.h,
      ),
    ).toBe(false);
  });

  it("joins runs of one line and keeps distant columns apart", () => {
    const page = pageGeometry(1, A4.width, A4.height, [
      run("HỢP", 100, 100, 30),
      run("ĐỒNG", 132, 100, 40),
      run("Cột phải", 400, 100, 60),
    ]);
    expect(page.blockedZones).toHaveLength(2);
    expect(page.anchors).toEqual([]);
  });

  it("asks for a manual check when the page has no text", () => {
    const page = pageGeometry(1, A4.width, A4.height, [run("  ", 0, 10)]);
    expect(page.contentCheck).toBe("MANUAL");
    expect(page.blockedZones).toEqual([]);
    expect(page.hasSignatureBlock).toBe(false);
  });

  it("keeps an unnamed area when the block prints no party", () => {
    const page = pageGeometry(1, A4.width, A4.height, [
      run("SIGNING AREA 3", 50, 200),
    ]);
    expect(page.anchors).toHaveLength(1);
    expect(page.anchors![0]).not.toHaveProperty("signerName");
    expect(page.anchors![0].stepNo).toBe(3);
  });
  it("finds the areas of a company's own contract from its Bên A / Bên B blocks", () => {
    // Side by side, no "VỊ TRÍ KÝ nn": the blank space down to each printed name is the area.
    const page = pageGeometry(2, A4.width, A4.height, [
      run("ĐẠI DIỆN BÊN A", 125, 122, 90),
      run("ĐẠI DIỆN BÊN B", 380, 122, 90),
      run("(Ký, ghi rõ họ tên và đóng dấu)", 95, 140, 150),
      run("(Ký, ghi rõ họ tên và đóng dấu)", 350, 140, 150),
      run("Nguyễn Văn An", 135, 252, 70),
      run("Trần Minh Thư", 390, 252, 70),
    ]);
    expect(page.hasSignatureBlock).toBe(true);
    expect(
      page.anchors?.map(({ stepNo, signerName, party }) => ({
        stepNo,
        signerName,
        party,
      })),
    ).toEqual([
      { stepNo: 1, signerName: "Nguyễn Văn An", party: "BUYER" },
      { stepNo: 2, signerName: "Trần Minh Thư", party: "SUPPLIER" },
    ]);
    const scale = 520 / A4.width;
    const [buyer, supplier] = page.anchors!;
    // Under the note, above the printed name, each in its own column.
    expect(buyer.y).toBeGreaterThan(140 * scale);
    expect(buyer.y + (buyer.h ?? 0)).toBeLessThan(252 * scale);
    expect(buyer.x).toBeLessThan(supplier.x);
    expect(supplier.x).toBeGreaterThan(300 * scale);
  });

  it("keeps the printed anchors when a page has them, and needs a printed name under a heading", () => {
    const lone = pageGeometry(2, A4.width, A4.height, [
      run("ĐẠI DIỆN BÊN A", 125, 122, 90),
      run("(Ký, ghi rõ họ tên và đóng dấu)", 95, 140, 150),
    ]);
    expect(lone.anchors).toEqual([]);
    expect(lone.hasSignatureBlock).toBe(false);
  });
});

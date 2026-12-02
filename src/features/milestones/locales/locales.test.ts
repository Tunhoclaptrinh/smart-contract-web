import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import i18n from "@/i18n";
import en from "./en.json";
import vi from "./vi.json";
import "./index";

const keysOf = (value: object, prefix = ""): string[] =>
  Object.entries(value).flatMap(([key, child]) =>
    child && typeof child === "object"
      ? keysOf(child, `${prefix}${key}.`)
      : [`${prefix}${key}`],
  );

describe("texts of the milestone screens", () => {
  it("have the same keys in Vietnamese and English", () => {
    expect(keysOf(vi).sort()).toEqual(keysOf(en).sort());
  });

  it("are registered as the milestones namespace in both languages when the screen's chunk loads", () => {
    expect(i18n.getResource("vi", "milestones", "payment.create.title")).toBe(
      "Lập lệnh chi",
    );
    expect(i18n.getResource("en", "milestones", "payment.create.title")).toBe(
      "Create payment order",
    );
  });

  it("stay out of src/locales, whose files all go into the entry bundle (75 kB gzip budget)", () => {
    for (const language of ["vi", "en"])
      expect(
        existsSync(
          resolve(process.cwd(), `src/locales/${language}/milestones.json`),
        ),
      ).toBe(false);
  });

  it("keep the menu label in the entry, since the menu shows before any screen opens", () => {
    expect(i18n.getResource("vi", "approvals", "nav")).toBe("Duyệt chi");
    expect(i18n.getResource("en", "approvals", "nav")).toBe("Payment approval");
  });
});

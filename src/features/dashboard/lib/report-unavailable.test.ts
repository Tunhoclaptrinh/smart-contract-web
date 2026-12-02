import { describe, expect, it } from "vitest";
import type { TFunction } from "i18next";
import { reportRows } from "./report";
import { overviewOf } from "./overview";
import { overviewFixture } from "../test/fixtures";
const t = ((key: string) => key) as unknown as TFunction;
describe("unavailable report facts", () => {
  it("keeps unavailable facts empty instead of exporting a zero", () => {
    const view = overviewOf(overviewFixture());
    const rows = reportRows(view, t, t);
    expect(rows.find((r) => r.item === "money.parts.paid")?.value).toBeNull();
    expect(rows.find((r) => r.item === "report.items.planned")?.value).toBe(
      "9007199254740993",
    );
  });
  it("keeps supplied zero decisions distinct from missing financial facts", () => {
    const view = overviewOf(overviewFixture());
    view.byDecision = { RELEASE: 0, REJECT: 0, HOLD: 0, PENALTY: 0 };
    view.holdReasons = [];
    expect(
      reportRows(view, t, t)
        .filter((row) => row.section === "report.sections.decisions")
        .map((row) => row.value),
    ).toEqual([0, 0, 0, 0]);
  });
});

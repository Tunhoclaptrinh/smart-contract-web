import { describe, expect, it, vi } from "vitest";
import { Profiler, type ProfilerOnRenderCallback } from "react";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithApp } from "@/test/render";
import type { Contract, Milestone } from "../../types";
import type { Names } from "./types";

// Each milestone item reads the document names once per render: counting the calls counts the
// items React drew, without timing anything.
const drawn = vi.fn();
vi.mock("../../hooks/useCatalog", () => ({
  useEvidenceTypes: () => drawn(),
  useContractTypes: () => undefined,
}));

const { MilestoneTimeline } = await import("./ContractMilestones");

/** A long contract: 40 milestones, the size where redrawing every item would show. */
const COUNT = 40;
const milestone = (sequence: number): Milestone => ({
  sequence,
  type: "ACCEPTANCE",
  name: `Nghiệm thu đợt ${sequence}`,
  paymentPercent: "2.50",
  plannedVnd: "25000000",
  dueDate: "2027-01-15",
  eventTypes: ["ACCEPTANCE"],
  latePenalty: true,
  approval: "CONTRACT",
  source: "WORKFLOW",
});

const contract = {
  id: "B010-2026-0001",
  state: "IN_REVIEW",
  milestones: Array.from({ length: COUNT }, (_, i) => milestone(i + 1)),
  members: [
    {
      userId: "u-owner",
      party: "BUYER",
      role: "CONTRACT_OWNER",
      duties: [{ sequence: 1, duty: "EXECUTOR" }],
    },
  ],
} as unknown as Contract; // Only the fields the timeline reads.

const names: Names = {
  buyer: "Nova An",
  supplier: "Phú Minh",
  who: (userId) => userId,
  organizationOf: () => "Nova An",
};

describe("MilestoneTimeline", () => {
  it("draws every milestone, the first one open", () => {
    renderWithApp(<MilestoneTimeline contract={contract} names={names} />);
    const heads = screen.getAllByTestId("milestone-head");
    expect(heads).toHaveLength(COUNT);
    expect(heads[0]).toHaveAttribute("aria-expanded", "true");
    expect(heads[1]).toHaveAttribute("aria-expanded", "false");
  });

  it("opening one milestone redraws that milestone only (memo, stable callbacks)", async () => {
    const commits: { actual: number; base: number }[] = [];
    const onRender: ProfilerOnRenderCallback = (_id, _phase, actual, base) =>
      commits.push({ actual, base });
    renderWithApp(
      <Profiler id="timeline" onRender={onRender}>
        <MilestoneTimeline contract={contract} names={names} />
      </Profiler>,
    );
    expect(drawn).toHaveBeenCalledTimes(COUNT);
    drawn.mockClear();
    commits.length = 0;

    const fifth = screen.getAllByTestId("milestone-item")[4];
    await userEvent.click(within(fifth).getByTestId("milestone-head"));

    expect(within(fifth).getByTestId("milestone-head")).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    // Without memo all 40 items redraw on each click; with it, only the one that changed.
    expect(drawn).toHaveBeenCalledTimes(1);
    // React's own measure agrees: the commit costs far less than drawing the whole list.
    const last = commits[commits.length - 1];
    expect(last.actual).toBeLessThan(last.base);
  });
});

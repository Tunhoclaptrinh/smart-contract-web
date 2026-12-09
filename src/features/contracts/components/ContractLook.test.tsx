// The look of the contract screens: the paper preview and the milestone summary, each
// rendered on its own.
import { describe, expect, it } from "vitest";
import { useState } from "react";
import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithApp } from "@/test/render";
import type { Contract, Milestone, MilestoneTypeRow } from "../types";
import { ContractPreview } from "./ContractPreview";
import { MilestoneBuilder } from "./MilestoneBuilder";

const milestone = (
  sequence: number,
  paymentPercent: string,
  plannedVnd: string,
  more: Partial<Milestone> = {},
): Milestone => ({
  sequence,
  type: "DELIVERY",
  name: `Mốc ${sequence}`,
  paymentPercent,
  plannedVnd,
  dueDate: "2027-03-12",
  eventTypes: ["DELIVERY"],
  latePenalty: true,
  approval: "CONTRACT",
  source: "WORKFLOW",
  ...more,
});

const contract = (more: Partial<Contract> = {}): Contract =>
  ({
    id: "B010-2026-0001",
    code: "B010-2026-0001",
    title: "Cung cấp máy chủ",
    state: "IN_REVIEW",
    type: "GOODS_SUPPLY",
    organizationId: "B010",
    supplierId: "S015",
    valueVnd: "1000000000",
    startDate: "2026-12-01",
    endDate: "2027-06-30",
    version: 2,
    approvalPolicy: "SINGLE_BUYER_APPROVAL",
    graceDays: 5,
    penaltyRatePct: "0.10",
    maxPenaltyPct: "8.00",
    paymentTermDays: 30,
    latePaymentRatePct: "10.00",
    milestones: [
      milestone(1, "40.00", "400000000", { latePenalty: false }),
      milestone(2, "60.00", "600000000", { source: "EDITED" }),
    ],
    members: [],
    signers: [],
    confirmations: [
      {
        party: "BUYER",
        organizationId: "B010",
        userId: "u-owner",
        contractVersion: 2,
        confirmedAt: "2026-12-01T10:00:00.000Z",
      },
    ],
    ...more,
  }) as Contract;

describe("contract preview", () => {
  it("fills the document with the terms typed so far", () => {
    renderWithApp(
      <ContractPreview
        terms={{
          code: "B010-2026-0001",
          type: "GOODS_SUPPLY",
          buyer: "Nova An Business JSC",
          supplier: "S015 · Phú Minh Technology JSC",
          valueVnd: "1250500000",
          startDate: "2026-12-01",
          maxPenaltyPct: "8.00",
        }}
      />,
    );
    const page = screen.getByTestId("contract-preview");
    expect(page).toHaveTextContent("HỢP ĐỒNG CUNG CẤP HÀNG HOÁ");
    expect(page).toHaveTextContent("B010-2026-0001");
    expect(page).toHaveTextContent("1.250.500.000 đồng");
    expect(page).toHaveTextContent("01/12/2026");
    expect(page).toHaveTextContent("S015 · Phú Minh Technology JSC");
  });

  it("leaves what is not typed yet open, and says the code comes on saving", () => {
    renderWithApp(<ContractPreview terms={{}} />);
    const page = screen.getByTestId("contract-preview");
    expect(page).toHaveTextContent("(cấp khi lưu nháp)");
    expect(within(page).getAllByText("……").length).toBeGreaterThan(3);
    expect(page).toHaveTextContent("Theo từng mốc");
  });
});

describe("milestone summary", () => {
  it("names the approver of the policy and says the milestones match the value", () => {
    const rows = contract().milestones;
    renderWithApp(
      <MilestoneBuilder value={rows}>
        <MilestoneBuilder.Summary
          approvalPolicy="SINGLE_BUYER_APPROVAL"
          valueVnd="1000000000"
        />
      </MilestoneBuilder>,
    );
    expect(screen.getByTestId("milestone-summary")).toHaveTextContent(
      "Chủ hợp đồng duyệt",
    );
    expect(screen.getByTestId("milestone-match")).toHaveTextContent(
      "Khớp giá trị hợp đồng",
    );
  });

  it("a split off 100% asks for it before the amounts mean anything", () => {
    const rows = [
      milestone(1, "40.00", "400000000"),
      milestone(2, "50.00", "600000000"),
    ];
    renderWithApp(
      <MilestoneBuilder value={rows}>
        <MilestoneBuilder.Summary
          approvalPolicy="SINGLE_BUYER_APPROVAL"
          valueVnd="1000000000"
        />
      </MilestoneBuilder>,
    );
    expect(screen.getByTestId("milestone-match")).toHaveTextContent(
      "Tổng phải đúng 100,00%",
    );
  });

  it("a share not priced yet waits for the save instead of matching", () => {
    const rows = [
      milestone(1, "40.00", "400000000"),
      milestone(2, "60.00", ""),
    ];
    renderWithApp(
      <MilestoneBuilder value={rows}>
        <MilestoneBuilder.Summary
          approvalPolicy="SINGLE_BUYER_APPROVAL"
          valueVnd="1000000000"
        />
      </MilestoneBuilder>,
    );
    const summary = screen.getByTestId("milestone-summary");
    expect(summary).toHaveTextContent("Tính lại khi lưu");
    expect(summary).not.toHaveTextContent("Khớp");
  });

  it("removing a milestone leaves every amount to the service, not a browser sum", async () => {
    function Editable() {
      const [rows, setRows] = useState([
        milestone(1, "40.00", "400000000"),
        milestone(2, "30.00", "300000000"),
        milestone(3, "30.00", "300000000"),
      ]);
      return (
        <MilestoneBuilder
          value={rows}
          onChange={setRows}
          // Rows can be added, so they can be removed too (only the table is shown here).
          addable={[{ id: "R:DELIVERY" } as MilestoneTypeRow]}
        >
          <MilestoneBuilder.Table />
          <MilestoneBuilder.Summary
            approvalPolicy="SINGLE_BUYER_APPROVAL"
            valueVnd="1000000000"
          />
        </MilestoneBuilder>
      );
    }
    renderWithApp(<Editable />);
    expect(screen.getByTestId("milestone-match")).toHaveTextContent("Khớp");
    await userEvent.setup().click(screen.getByTestId("milestone-remove-3"));
    const summary = screen.getByTestId("milestone-summary");
    expect(summary).not.toHaveTextContent("700.000.000");
    expect(summary).not.toHaveTextContent("Khớp");
  });

  it("typing the same share back keeps the service's amount", async () => {
    const changes: Milestone[][] = [];
    function Editable() {
      const [rows, setRows] = useState([milestone(1, "100", "1000000000")]);
      return (
        <MilestoneBuilder
          value={rows}
          onChange={(next) => {
            changes.push(next);
            setRows(next);
          }}
        >
          <MilestoneBuilder.Table />
        </MilestoneBuilder>
      );
    }
    renderWithApp(<Editable />);
    const share = screen.getByRole("textbox", { name: "Tỷ lệ (%) 1" });
    // React only reports a change it has not seen: make it see "100" typed in afresh.
    (
      share as HTMLInputElement & {
        _valueTracker?: { setValue: (value: string) => void };
      }
    )._valueTracker?.setValue("");
    fireEvent.change(share, { target: { value: "100" } });
    expect(changes).toHaveLength(1);
    expect(changes[0][0]).toMatchObject({
      paymentPercent: "100",
      plannedVnd: "1000000000",
    });
    expect(screen.queryByTestId("amount-on-save")).not.toBeInTheDocument();
    expect(screen.getByTestId("milestone-table")).toHaveTextContent(
      "1.000.000.000",
    );
    // A different share does leave the amount to the save.
    await userEvent.setup().type(share, "{Backspace}");
    expect(await screen.findByTestId("amount-on-save")).toHaveTextContent(
      "Tính lại khi lưu",
    );
    expect(changes.at(-1)![0].plannedVnd).toBe("");
  });
});

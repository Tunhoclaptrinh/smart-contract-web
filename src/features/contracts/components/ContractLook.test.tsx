// The CodeCash look of the contract screens: the paper preview, the milestone summary and the
// review overview, each rendered on its own.
import { describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import { renderWithApp } from "@/test/render";
import type { Contract, Milestone } from "../types";
import { ContractPreview } from "./ContractPreview";
import { MilestoneBuilder } from "./MilestoneBuilder";
import { MilestoneTimeline, ReviewSummary } from "./ReviewOverview";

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
});

describe("review overview", () => {
  it("counts the milestones, those with a penalty and the parties who confirmed this version", () => {
    renderWithApp(<ReviewSummary contract={contract()} />);
    const summary = screen.getByTestId("review-summary");
    expect(summary).toHaveTextContent("1.000.000.000");
    expect(summary).toHaveTextContent("1/2");
    expect(screen.getByRole("progressbar")).toHaveAttribute(
      "aria-valuenow",
      "1",
    );
  });

  it("shows the rule set pinned to the contract, with its version", () => {
    renderWithApp(
      <ReviewSummary
        contract={contract({
          ruleSetId: "R_GOODS_STD",
          ruleSetVersion: "1.0.0",
        })}
      />,
    );
    // The readable name of the rule set, with the version pinned.
    expect(screen.getByTestId("review-rule-set")).toHaveTextContent(
      "Hàng hoá tiêu chuẩn · 1.0.0",
    );
  });

  it("an older contract without a rule set shows no such line", () => {
    renderWithApp(<ReviewSummary contract={contract()} />);
    expect(screen.queryByTestId("review-rule-set")).not.toBeInTheDocument();
  });

  it("an older confirmation does not count for the version shown", () => {
    renderWithApp(<ReviewSummary contract={contract({ version: 3 })} />);
    expect(screen.getByTestId("review-summary")).toHaveTextContent("0/2");
  });

  it("lists each milestone with its share, amount, due date and documents", () => {
    renderWithApp(<MilestoneTimeline contract={contract()} />);
    const items = within(screen.getByTestId("milestone-timeline")).getAllByRole(
      "listitem",
    );
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("40.00%");
    expect(items[0]).toHaveTextContent("Không phạt chậm");
    expect(items[1]).toHaveTextContent("Hạn 12/03/2027");
    expect(items[1]).toHaveTextContent("Đã sửa");
  });
});

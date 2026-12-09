import { beforeEach, describe, expect, it, vi } from "vitest";
import { App as AntApp } from "antd";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithApp } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";
import { rowsFromSuggestions } from "../lib/suggestions";
import type {
  MilestoneSuggestion,
  MilestoneSuggestions,
  MilestoneTypeRow,
} from "../types";
import { MilestoneSuggest } from "./MilestoneSuggest";

// pdf.js does not run in jsdom: the page beside the table shows which sentence it marks.
vi.mock("./PdfQuote", () => ({
  PdfQuote: ({ page, quote }: { page?: number; quote?: string }) => (
    <div data-testid="pdf-quote">
      {page ?? "?"}: {quote}
    </div>
  ),
}));
// pdf.js does not run in jsdom: the text of the "PDF" is given here.
const pages = vi.hoisted(() => ({
  value: [{ page: 3, text: "Đợt 1: Tạm ứng 30%…" }] as {
    page: number;
    text: string;
  }[],
}));
vi.mock("../lib/pdf-text", () => ({
  readPdfText: () => Promise.resolve(pages.value),
}));
beforeEach(() => {
  pages.value = [{ page: 3, text: "Đợt 1: Tạm ứng 30%…" }];
});

const typeRow = (
  type: string,
  name: string,
  eventTypes: string[],
): MilestoneTypeRow => ({
  id: `R_GOODS_STD:${type}`,
  version: 1,
  ruleSetId: "R_GOODS_STD",
  type,
  name,
  description: "",
  eventTypes,
  latePenalty: type !== "OTHER",
  offsetDays: 0,
  active: true,
  origin: "SEED",
});
const TYPES = [
  typeRow("SIGNING", "Ký hợp đồng", ["SIGNED_CONTRACT"]),
  typeRow("ACCEPTANCE", "Nghiệm thu", ["ACCEPTANCE"]),
  typeRow("OTHER", "Mốc khác", ["ACCEPTANCE"]),
];

const suggestion = (
  fields: Partial<MilestoneSuggestion>,
): MilestoneSuggestion => ({
  sequence: 1,
  type: "OTHER",
  name: "",
  paymentPercent: "30",
  dueDate: "2027-03-15",
  dueText: null,
  evidenceNote: null,
  confidence: "high",
  reason: "",
  quote: "Đợt 1",
  page: 3,
  problems: [],
  ...fields,
});
const RESULT: MilestoneSuggestions = {
  terms: {
    title: "Hợp đồng cung cấp thiết bị",
    valueVnd: "500000000",
    valueQuote: "Giá trị hợp đồng là 500.000.000 đồng.",
    startDate: "2027-01-01",
    endDate: "2027-12-31",
    periodQuote: "Từ ngày 01/01/2027 đến hết ngày 31/12/2027.",
    problems: [],
  },
  milestones: [
    suggestion({
      type: "SIGNING",
      name: "Tạm ứng",
      dueDate: null,
      dueText: "trong vòng 7 ngày kể từ ngày ký",
      dueAfter: { days: 7, workingDays: false, from: "SIGNING" },
      suggestedDueDate: "2027-01-08",
      problems: ["DUE_DATE_MISSING"],
    }),
    suggestion({
      sequence: 2,
      name: "Duyệt bản thiết kế",
      paymentPercent: "40",
      evidenceNote: "Biên bản duyệt thiết kế",
      confidence: "low",
      quote: "Đợt 2: Thanh toán 40% sau khi Bên A duyệt bản thiết kế",
    }),
    suggestion({
      sequence: 3,
      type: "ACCEPTANCE",
      dueDate: "2027-06-30",
    }),
  ],
  totalPercent: "100",
  missingPercent: "0",
  problems: [],
  model: "claude-opus-5-5",
};

const contract = {
  type: "GOODS_SUPPLY",
  valueVnd: "500000000",
  startDate: "2027-01-01",
  endDate: "2027-12-31",
};
const pdf = () =>
  new File(["%PDF"], "hop-dong.pdf", { type: "application/pdf" });

describe("rowsFromSuggestions", () => {
  it("builds rows as 'Thêm mốc' does, with the contract's shares, dates and Mốc khác names", () => {
    const rows = rowsFromSuggestions(RESULT.milestones, TYPES);
    expect(
      rows.map((r) => [r.type, r.name, r.paymentPercent, r.dueDate, r.source]),
    ).toEqual([
      ["SIGNING", "Ký hợp đồng", "30", "", "ADDED"],
      ["OTHER", "Duyệt bản thiết kế", "40", "2027-03-15", "ADDED"],
      ["ACCEPTANCE", "Nghiệm thu", "30", "2027-06-30", "ADDED"],
    ]);
    // Documents come from the milestone type; only a Mốc khác keeps the contract's note.
    expect(rows[0].eventTypes).toEqual(["SIGNED_CONTRACT"]);
    expect(rows[1].evidenceNote).toBe("Biên bản duyệt thiết kế");
    expect(rows[2].evidenceNote).toBe("");
    // Distinct keys below 1 until the service numbers them.
    expect(new Set(rows.map((r) => r.sequence)).size).toBe(3);
    expect(rows.every((r) => r.sequence < 1)).toBe(true);
  });

  it("keeps the table's row of a suggested type instead of removing and adding it", () => {
    const workflow = rowsFromSuggestions(
      [suggestion({ type: "SIGNING" })],
      TYPES,
    ).map((row) => ({ ...row, sequence: 1, source: "WORKFLOW" as const }));
    const rows = rowsFromSuggestions(RESULT.milestones, TYPES, workflow);
    expect(rows.map((r) => [r.sequence, r.type, r.source])).toEqual([
      [1, "SIGNING", "EDITED"],
      [-1, "OTHER", "ADDED"],
      [-2, "ACCEPTANCE", "ADDED"],
    ]);
  });

  it("leaves a new share unpriced (the service prices it on save) and keeps an unchanged one", () => {
    const workflow = rowsFromSuggestions(
      [suggestion({ type: "SIGNING" }), suggestion({ type: "ACCEPTANCE" })],
      TYPES,
    ).map((row, i) => ({
      ...row,
      sequence: i + 1,
      plannedVnd: i ? "350000000" : "150000000",
      source: "WORKFLOW" as const,
    }));
    const rows = rowsFromSuggestions(
      [
        suggestion({ type: "SIGNING", paymentPercent: "20" }),
        suggestion({ type: "ACCEPTANCE", paymentPercent: "30" }),
      ],
      TYPES,
      workflow,
    );
    // 30% → 20%: the old amount no longer holds; 30% stays: its amount does.
    expect(rows.map((r) => r.plannedVnd)).toEqual(["", "350000000"]);
  });

  it("turns a type the rule set does not offer into Mốc khác, keeping the contract's name", () => {
    const rows = rowsFromSuggestions(
      [suggestion({ type: "KICKOFF", name: "Khởi động dự án" })],
      TYPES,
    );
    expect(rows.map((r) => [r.type, r.name, r.paymentPercent])).toEqual([
      ["OTHER", "Khởi động dự án", "30"],
    ]);
  });
});

describe("MilestoneSuggest", () => {
  it("shows each milestone with its sentence and applies them only once all are confirmed", async () => {
    let sent: unknown;
    server.use(
      http.post("*/contracts/milestone-suggestions", async ({ request }) => {
        sent = await request.json();
        return ok(RESULT);
      }),
    );
    const onApply = vi.fn();
    const user = userEvent.setup();
    renderWithApp(
      <AntApp>
        <MilestoneSuggest
          contract={contract}
          types={TYPES}
          current={[]}
          onApply={onApply}
        />
      </AntApp>,
    );
    await user.upload(screen.getByTestId("milestones-suggest-file"), pdf());

    const table = await screen.findByTestId("milestones-suggest-table");
    expect(sent).toMatchObject({ type: "GOODS_SUPPLY", pages: pages.value });
    expect(within(table).getByText(/Duyệt bản thiết kế$/)).toBeInTheDocument();
    expect(
      within(table).getByText("Hạn: trong vòng 7 ngày kể từ ngày ký"),
    ).toBeInTheDocument();
    expect(within(table).getByText("Cần nhập hạn")).toBeInTheDocument();
    expect(within(table).getByText("Máy không chắc")).toBeInTheDocument();
    // The file beside the table shows the first sentence, then the row clicked.
    expect(screen.getByTestId("pdf-quote")).toHaveTextContent("3: Đợt 1");
    await user.click(within(table).getByText(/Duyệt bản thiết kế$/));
    expect(screen.getByTestId("pdf-quote")).toHaveTextContent(
      "Đợt 2: Thanh toán 40%",
    );

    // A relative deadline: the date it falls on if signed on the start date, taken in one click.
    expect(screen.getByTestId("suggested-due")).toHaveTextContent(
      "Nếu ký ngày bắt đầu hợp đồng (01/01/2027) thì hạn là 08/01/2027.",
    );
    await user.click(screen.getByRole("button", { name: "Dùng ngày này" }));
    expect(within(table).getByText("Hạn 08/01/2027")).toBeInTheDocument();
    expect(within(table).getByText("Ngày gợi ý")).toBeInTheDocument();
    expect(within(table).queryByText("Cần nhập hạn")).not.toBeInTheDocument();

    const apply = screen.getByTestId("milestones-suggest-apply");
    expect(apply).toBeDisabled();
    await user.click(screen.getByRole("checkbox", { name: "Xác nhận mốc 1" }));
    // Confirming one opens the next: the file marks its sentence.
    expect(screen.getByTestId("pdf-quote")).toHaveTextContent(
      "Đợt 2: Thanh toán 40%",
    );
    await user.click(screen.getByRole("checkbox", { name: "Xác nhận mốc 2" }));
    expect(apply).toBeDisabled();
    await user.click(screen.getByRole("checkbox", { name: "Xác nhận mốc 3" }));
    expect(apply).toBeEnabled();
    await user.click(apply);

    expect(onApply).toHaveBeenCalledTimes(1);
    expect(onApply.mock.calls[0][0]).toHaveLength(3);
    expect(onApply.mock.calls[0][0][0].dueDate).toBe("2027-01-08");
  });

  it("opens the milestones read on step 1 at once, without reading the file again", async () => {
    let calls = 0;
    server.use(
      http.post("*/contracts/milestone-suggestions", () => {
        calls += 1;
        return ok(RESULT);
      }),
    );
    const onClosed = vi.fn();
    const user = userEvent.setup();
    renderWithApp(
      <AntApp>
        <MilestoneSuggest
          contract={contract}
          types={TYPES}
          current={[]}
          onApply={vi.fn()}
          opened={{ result: RESULT, file: pdf() }}
          onClosed={onClosed}
        />
      </AntApp>,
    );
    expect(
      await screen.findByTestId("milestones-suggest-table"),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Huỷ" }));
    expect(onClosed).toHaveBeenCalledTimes(1);
    expect(calls).toBe(0);
  });

  it("asks for the milestones by hand when the server has no reader", async () => {
    server.use(
      http.post("*/contracts/milestone-suggestions", () =>
        fail(503, "MILESTONE_READER_UNAVAILABLE"),
      ),
    );
    const user = userEvent.setup();
    renderWithApp(
      <AntApp>
        <MilestoneSuggest
          contract={contract}
          types={TYPES}
          current={[]}
          onApply={vi.fn()}
        />
      </AntApp>,
    );
    await user.upload(screen.getByTestId("milestones-suggest-file"), pdf());
    expect(
      await screen.findByTestId("milestones-suggest-error"),
    ).toHaveTextContent("Gợi ý mốc chưa được bật trên máy chủ");
  });

  it("says a scanned file has no text, without calling the server", async () => {
    pages.value = [];
    let calls = 0;
    server.use(
      http.post("*/contracts/milestone-suggestions", () => {
        calls += 1;
        return ok(RESULT);
      }),
    );
    const user = userEvent.setup();
    renderWithApp(
      <AntApp>
        <MilestoneSuggest
          contract={contract}
          types={TYPES}
          current={[]}
          onApply={vi.fn()}
        />
      </AntApp>,
    );
    await user.upload(screen.getByTestId("milestones-suggest-file"), pdf());
    expect(
      await screen.findByTestId("milestones-suggest-error"),
    ).toHaveTextContent("bản scan");
    expect(calls).toBe(0);
  });

  it("offers to read again with the draft's type when step 1 read the file as another", async () => {
    let sent: { type?: string } = {};
    server.use(
      http.post("*/contracts/milestone-suggestions", async ({ request }) => {
        sent = (await request.json()) as { type?: string };
        return ok({
          ...RESULT,
          terms: { ...RESULT.terms, contractType: "SERVICES" },
        });
      }),
    );
    const user = userEvent.setup();
    renderWithApp(
      <AntApp>
        <MilestoneSuggest
          contract={contract}
          types={TYPES}
          current={[]}
          onApply={vi.fn()}
          opened={{
            file: pdf(),
            result: {
              ...RESULT,
              terms: { ...RESULT.terms, contractType: "SERVICES" },
              milestones: [
                suggestion({ type: "KICKOFF", name: "Khởi động dự án" }),
                suggestion({ sequence: 2, name: "Nộp bảo lãnh" }),
              ],
            },
          }}
        />
      </AntApp>,
    );
    const table = await screen.findByTestId("milestones-suggest-table");
    expect(
      screen.getByTestId("milestones-suggest-other-type"),
    ).toHaveTextContent(
      'File được đọc theo loại "Dịch vụ", còn bản nháp là "Cung cấp hàng hoá"',
    );
    // A type the draft's rule set lacks shows as the custom milestone it will become.
    expect(within(table).getByText("Khởi động dự án")).toBeInTheDocument();
    expect(
      within(table).getByText(
        /không có trong danh mục của loại hợp đồng đang chọn/,
      ),
    ).toBeInTheDocument();
    // A real custom milestone says why, and what to ask the administrator.
    expect(screen.getByTestId("suggestion-custom-note")).toHaveTextContent(
      "Nếu hay gặp, nhờ quản trị thêm vào danh mục mốc",
    );

    await user.click(screen.getByTestId("milestones-suggest-reread"));
    // Read again with the draft's type: its milestone types, and no warning any more.
    await vi.waitFor(() => expect(sent.type).toBe("GOODS_SUPPLY"), {
      timeout: 5000,
    });
    await vi.waitFor(
      () =>
        expect(
          screen.queryByTestId("milestones-suggest-other-type"),
        ).not.toBeInTheDocument(),
      { timeout: 5000 },
    );
  });
});

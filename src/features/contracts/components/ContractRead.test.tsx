import { describe, expect, it, vi } from "vitest";
import { App as AntApp } from "antd";
import dayjs from "dayjs";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithApp, testUser } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";
import type { MilestoneSuggestions } from "../types";
import { matchSupplier, nameKey } from "../lib/suggestions";
import { ContractRead } from "./ContractRead";

// pdf.js does not run in jsdom: the page beside the table shows which sentence it marks.
vi.mock("./PdfQuote", () => ({
  PdfQuote: ({ page, quote }: { page?: number; quote?: string }) => (
    <div data-testid="pdf-quote">
      {page ?? "?"}: {quote}
    </div>
  ),
}));
// pdf.js does not run in jsdom: the text of the "PDF" is given here.
vi.mock("../lib/pdf-text", () => ({
  readPdfText: () =>
    Promise.resolve([
      { page: 1, text: "Giá trị hợp đồng là 800.000.000 đồng." },
    ]),
}));

const RESULT: MilestoneSuggestions = {
  terms: {
    title: "Hợp đồng thiết kế nội thất",
    valueVnd: "800000000",
    valueQuote: "Giá trị hợp đồng là 800.000.000 đồng.",
    startDate: "2027-01-05",
    endDate: "2027-12-31",
    periodQuote: null,
    contractType: "SERVICES",
    contractTypeQuote: "Bên B thiết kế và thi công nội thất văn phòng.",
    supplierName: "CÔNG TY TNHH NỘI THẤT AN PHÁT",
    supplierTaxCode: "0101234567",
    supplierQuote: "Bên B: Công ty TNHH Nội thất An Phát.",
    graceDays: 5,
    penaltyRatePct: "0.10",
    maxPenaltyPct: "8.00",
    penaltyQuote: "Chậm quá 5 ngày, Bên B chịu phạt 0,1% mỗi ngày, tối đa 8%.",
    paymentTermDays: 15,
    latePaymentRatePct: "12.00",
    paymentQuote: "Bên A thanh toán trong 15 ngày, chậm trả chịu lãi 12%/năm.",
    problems: ["PERIOD_QUOTE_NOT_FOUND"],
  },
  milestones: [],
  totalPercent: "0",
  missingPercent: "100",
  problems: ["NONE_FOUND"],
  model: "gpt-4o-mini",
};
const SUPPLIERS = [
  { id: "org-anphat", name: "Nội thất An Phát" },
  { id: "org-other", name: "Công ty Cổ phần Thiết bị Bình Minh" },
];
const pdf = () =>
  new File(["%PDF"], "hop-dong.pdf", { type: "application/pdf" });

describe("ContractRead", () => {
  it("shows the terms read beside what the form holds and fills the form with them", async () => {
    let sent: unknown;
    server.use(
      http.post("*/contracts/milestone-suggestions", async ({ request }) => {
        sent = await request.json();
        return ok({ ...RESULT, milestones: [{}, {}], problems: [] });
      }),
    );
    const onApply = vi.fn();
    const user = userEvent.setup();
    renderWithApp(
      <AntApp>
        <ContractRead
          current={{ valueVnd: "1000000000", type: "GOODS_SUPPLY" }}
          typeName={(code) =>
            ({ SERVICES: "Dịch vụ", GOODS_SUPPLY: "Hàng hoá" })[code] ?? code
          }
          suppliers={SUPPLIERS}
          onApply={onApply}
        />
      </AntApp>,
    );
    await user.upload(screen.getByTestId("contract-read-file"), pdf());

    const table = await screen.findByTestId("contract-read-table");
    // Only the pages go: the service recognises the type, the file's own value is used.
    expect(sent).toEqual({
      pages: [{ page: 1, text: "Giá trị hợp đồng là 800.000.000 đồng." }],
    });
    // The type read replaces the one picked; the supplier is matched to the platform's.
    expect(
      within(table).getByTitle("Biểu mẫu đang ghi: Hàng hoá"),
    ).toBeInTheDocument();
    expect(within(table).getByText("Dịch vụ")).toBeInTheDocument();
    expect(
      within(table).getByText("Nội thất An Phát · MST 0101234567"),
    ).toBeInTheDocument();
    expect(
      within(table).getByText("Ân hạn 5 ngày · 0,1%/ngày · trần 8%"),
    ).toBeInTheDocument();
    expect(
      within(table).getByText("Hợp đồng thiết kế nội thất"),
    ).toBeInTheDocument();
    // What the form holds is struck out before what the file says.
    expect(
      within(table).getByTitle("Biểu mẫu đang ghi: 1.000.000.000 ₫"),
    ).toBeInTheDocument();
    expect(
      within(table).getByText("Không thấy câu gốc trong file"),
    ).toBeInTheDocument();
    // The type's sentence is marked first; the title is found as it reads.
    expect(screen.getByTestId("pdf-quote")).toHaveTextContent(
      "?: Bên B thiết kế và thi công nội thất văn phòng.",
    );
    await user.click(within(table).getByText("Tên hợp đồng"));
    expect(screen.getByTestId("pdf-quote")).toHaveTextContent(
      "?: Hợp đồng thiết kế nội thất",
    );
    expect(screen.getByTestId("contract-read-milestones")).toHaveTextContent(
      "Đọc được 2 đợt thanh toán",
    );

    // The payment terms are left as the form has them.
    await user.click(screen.getByTestId("contract-read-take-payment"));
    expect(screen.getByTestId("contract-read-apply")).toHaveTextContent(
      "Điền 6 mục vào biểu mẫu",
    );
    await user.click(screen.getByTestId("contract-read-apply"));
    expect(onApply).toHaveBeenCalledTimes(1);
    const [terms, file] = onApply.mock.calls[0];
    expect(terms).toMatchObject({
      type: "SERVICES",
      workflowId: undefined,
      supplierId: "org-anphat",
      graceDays: 5,
      penaltyRatePct: "0.10",
      maxPenaltyPct: "8.00",
    });
    expect(terms).not.toHaveProperty("paymentTermDays");
    expect(terms.title).toBe("Hợp đồng thiết kế nội thất");
    expect(terms.valueVnd).toBe("800000000");
    expect(
      terms.period.map((d: dayjs.Dayjs) => d.format("YYYY-MM-DD")),
    ).toEqual(["2027-01-05", "2027-12-31"]);
    expect(file.name).toBe("hop-dong.pdf");
  });

  it("reads before a contract type is picked, and leaves an unknown supplier to the drafter", async () => {
    server.use(
      http.post("*/contracts/milestone-suggestions", () =>
        ok({
          ...RESULT,
          terms: { ...RESULT.terms, supplierName: "Công ty CP Lạ Hoắc" },
        }),
      ),
    );
    const onApply = vi.fn();
    const user = userEvent.setup();
    renderWithApp(
      <AntApp>
        <ContractRead
          current={{}}
          typeName={(code) => code}
          suppliers={SUPPLIERS}
          onApply={onApply}
        />
      </AntApp>,
    );
    expect(screen.getByTestId("contract-read")).toBeEnabled();
    await user.upload(screen.getByTestId("contract-read-file"), pdf());
    const table = await screen.findByTestId("contract-read-table");
    expect(
      within(table).getByText(/Chưa có nhà cung cấp này trong hệ thống/),
    ).toBeInTheDocument();
    expect(screen.getByTestId("contract-read-take-supplier")).toBeDisabled();
    await user.click(screen.getByTestId("contract-read-apply"));
    expect(onApply.mock.calls[0][0]).not.toHaveProperty("supplierId");
  });

  it("finds the supplier by its tax code before its name", async () => {
    server.use(
      http.post("*/contracts/milestone-suggestions", () =>
        ok({
          ...RESULT,
          terms: { ...RESULT.terms, supplierName: "Tên viết khác hẳn" },
        }),
      ),
    );
    const onApply = vi.fn();
    const user = userEvent.setup();
    renderWithApp(
      <AntApp>
        <ContractRead
          current={{}}
          typeName={(code) => code}
          suppliers={[
            ...SUPPLIERS,
            { id: "S099", name: "S099 · An Phát", taxCode: "0101234567" },
          ]}
          onApply={onApply}
        />
      </AntApp>,
    );
    await user.upload(screen.getByTestId("contract-read-file"), pdf());
    await screen.findByTestId("contract-read-table");
    await user.click(screen.getByTestId("contract-read-apply"));
    expect(onApply.mock.calls[0][0]).toMatchObject({ supplierId: "S099" });
  });

  it("flags the supplier's terms that miss the company's standard terms before taking them", async () => {
    server.use(
      http.post("*/contracts/milestone-suggestions", () => ok(RESULT)),
    );
    const user = userEvent.setup();
    renderWithApp(
      <AntApp>
        <ContractRead
          current={{}}
          typeName={(code) => code}
          suppliers={SUPPLIERS}
          onApply={vi.fn()}
        />
      </AntApp>,
    );
    await user.upload(screen.getByTestId("contract-read-file"), pdf());
    const table = await screen.findByTestId("contract-read-table");
    // 15 days to pay is the fallback (30 the standard): needs review; the penalty meets it.
    expect(
      await within(table).findByText(
        /Lệch chuẩn công ty: Thời hạn thanh toán Cần xem xét \(chuẩn từ 30 ngày\)/,
      ),
    ).toBeInTheDocument();
    expect(within(table).queryByText(/Phạt chậm mỗi ngày Cần/)).toBeNull();
  });

  it("asks for the terms by hand when the model fails", async () => {
    server.use(
      http.post("*/contracts/milestone-suggestions", () =>
        fail(502, "MILESTONE_READER_FAILED"),
      ),
    );
    const user = userEvent.setup();
    renderWithApp(
      <AntApp>
        <ContractRead
          current={{}}
          typeName={(code) => code}
          suppliers={[]}
          onApply={vi.fn()}
        />
      </AntApp>,
    );
    await user.upload(screen.getByTestId("contract-read-file"), pdf());
    expect(await screen.findByTestId("contract-read-error")).toHaveTextContent(
      "Không đọc được hợp đồng này",
    );
  });
});

describe("matchSupplier", () => {
  it("compares names without accents, case, punctuation or legal form", () => {
    expect(nameKey("CÔNG TY TNHH Nội thất An Phát.")).toBe("noi that an phat");
    expect(nameKey("Công ty Cổ phần Đông Á (JSC)")).toBe("dong a");
  });

  it("finds the one supplier the contract names, or none when unsure", () => {
    expect(matchSupplier("CÔNG TY TNHH NỘI THẤT AN PHÁT", SUPPLIERS)).toBe(
      "org-anphat",
    );
    expect(matchSupplier("Thiết bị Bình Minh", SUPPLIERS)).toBe("org-other");
    expect(matchSupplier("Công ty CP Lạ Hoắc", SUPPLIERS)).toBeNull();
    expect(matchSupplier(null, SUPPLIERS)).toBeNull();
    // Two names alike: the drafter picks.
    expect(
      matchSupplier("An Phát", [
        ...SUPPLIERS,
        { id: "org-2", name: "An Phát Logistics" },
      ]),
    ).toBeNull();
  });

  it("leaves the pick to the drafter when two suppliers have the very same name", () => {
    expect(
      matchSupplier("An Phát", [
        { id: "org-1", name: "Công ty TNHH An Phát" },
        { id: "org-2", name: "AN PHÁT JSC" },
      ]),
    ).toBeNull();
  });

  it("matches nothing on a name shorter than three letters", () => {
    // "Á" is the whole name once the legal form is left out: too short to tell.
    expect(
      matchSupplier("Công ty TNHH Á", [{ id: "org-a", name: "Á" }]),
    ).toBeNull();
    expect(matchSupplier("", SUPPLIERS)).toBeNull();
  });
});

describe("ContractRead when no contract type fits", () => {
  const noType = {
    ...RESULT,
    terms: {
      ...RESULT.terms,
      contractType: null,
      contractTypeQuote: "Bên A thuê Bên B xe đưa đón nhân viên hằng ngày.",
    },
  };
  const open = async (permissions: string[]) => {
    server.use(
      http.post("*/contracts/milestone-suggestions", () => ok(noType)),
    );
    const user = userEvent.setup();
    renderWithApp(
      <AntApp>
        <ContractRead
          current={{}}
          typeName={(code) => code}
          suppliers={SUPPLIERS}
          onApply={vi.fn()}
        />
      </AntApp>,
      { user: testUser({ permissions }) },
    );
    await user.upload(screen.getByTestId("contract-read-file"), pdf());
    return screen.findByTestId("contract-read-table");
  };

  it("tells the drafter no type fits and to ask the administrator, with the sentence read", async () => {
    const table = await open(["contracts:create"]);
    expect(
      within(table).getByTestId("contract-read-type-missing"),
    ).toHaveTextContent("Chưa có loại hợp đồng phù hợp");
    expect(
      within(table).getByText(
        "“Bên A thuê Bên B xe đưa đón nhân viên hằng ngày.”",
      ),
    ).toBeInTheDocument();
    expect(
      within(table).getByText(/nhờ quản trị công ty thêm loại này/),
    ).toBeInTheDocument();
    expect(
      within(table).queryByTestId("contract-read-add-type"),
    ).not.toBeInTheDocument();
    // Nothing to take for the type: the drafter picks it in the form.
    expect(
      screen.getByTestId("contract-read-take-contractType"),
    ).toBeDisabled();
  });

  it("offers an administrator to add the type in a new tab", async () => {
    const table = await open(["contracts:create", "contract-templates:create"]);
    const add = within(table).getByTestId("contract-read-add-type");
    expect(add).toHaveAttribute("href", "/platform/contract-types");
    expect(add).toHaveAttribute("target", "_blank");
    expect(within(table).getByText(/thêm loại mới/)).toBeInTheDocument();
  });
});

describe("ContractRead with terms the reader had to guess", () => {
  it("flags them and leaves them unticked until the drafter takes them", async () => {
    server.use(
      http.post("*/contracts/milestone-suggestions", () =>
        ok({
          ...RESULT,
          terms: {
            ...RESULT.terms,
            paymentTermDays: null,
            latePaymentRatePct: null,
            unsure: ["value", "payment"],
          },
        }),
      ),
    );
    const onApply = vi.fn();
    const user = userEvent.setup();
    renderWithApp(
      <AntApp>
        <ContractRead
          current={{}}
          typeName={(code) => code}
          suppliers={SUPPLIERS}
          onApply={onApply}
        />
      </AntApp>,
    );
    await user.upload(screen.getByTestId("contract-read-file"), pdf());
    await screen.findByTestId("contract-read-table");

    expect(
      screen.getByTestId("contract-read-unsure-valueVnd"),
    ).toHaveTextContent("Máy chưa chắc");
    // The payment terms were not read: nothing to flag there.
    expect(screen.queryByTestId("contract-read-unsure-payment")).toBeNull();
    expect(screen.queryByTestId("contract-read-unsure-supplier")).toBeNull();
    expect(screen.getByTestId("contract-read-take-valueVnd")).not.toBeChecked();
    expect(screen.getByTestId("contract-read-take-supplier")).toBeChecked();

    // Taken anyway once checked.
    await user.click(screen.getByTestId("contract-read-take-valueVnd"));
    await user.click(screen.getByTestId("contract-read-apply"));
    expect(onApply.mock.calls[0][0]).toMatchObject({ valueVnd: "800000000" });
  });
});

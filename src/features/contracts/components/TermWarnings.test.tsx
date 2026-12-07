import { describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import { App } from "antd";
import { renderWithApp } from "@/test/render";
import type { TermWarning } from "../lib/standards";
import type { Contract } from "../types";
import { TermWarnings } from "./TermWarnings";

const review: TermWarning = {
  field: "penaltyRatePct",
  verdict: "REVIEW",
  actual: "0.08",
  op: "MIN",
  standard: "0.10",
  fallback: "0.05",
  note: "Hỏi pháp chế nếu dưới 0,05 %.",
};
const unacceptable: TermWarning = {
  field: "graceDays",
  verdict: "UNACCEPTABLE",
  actual: "12",
  op: "MAX",
  standard: "5",
  fallback: "10",
};
const contract = (more: Partial<Contract> = {}) => ({
  id: "B010-2026-0001",
  version: 3,
  termWarnings: [review, unacceptable],
  ...more,
});

function renderBox(value: ReturnType<typeof contract>) {
  return renderWithApp(
    <App>
      <TermWarnings contract={value} />
    </App>,
    { path: "/contracts/B010-2026-0001" },
  );
}

describe("term warnings on review", () => {
  it("lists each term that misses the company's standard, with its verdict and guidance", () => {
    renderBox(contract());
    const box = screen.getByTestId("term-warnings");
    expect(box).toHaveTextContent("2 điều khoản lệch chuẩn của công ty");
    const rows = within(box).getAllByTestId("term-warning");
    expect(rows[0]).toHaveTextContent(
      "Phạt chậm mỗi ngày: hợp đồng ghi 0,08 %, chuẩn từ 0,10 %. Chấp nhận được từ 0,05 %.",
    );
    expect(rows[0]).toHaveTextContent("Hỏi pháp chế nếu dưới 0,05 %.");
    expect(rows[1]).toHaveTextContent("Không chấp nhận");
    expect(rows[1]).toHaveTextContent("hợp đồng ghi 12 ngày, chuẩn đến 5 ngày");
  });

  it("shows nothing when every term meets the standard", () => {
    renderBox(contract({ termWarnings: [] }));
    expect(screen.queryByTestId("term-warnings")).toBeNull();
  });
});

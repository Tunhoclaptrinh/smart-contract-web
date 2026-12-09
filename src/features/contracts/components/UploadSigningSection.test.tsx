import { describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithApp } from "@/test/render";
import type { Party, Signer } from "../types";
import { UploadSigningSection } from "./UploadSigningSection";

const PEOPLE: Record<Party, { value: string; label: string }[]> = {
  BUYER: [{ value: "u-owner", label: "Nguyễn Văn An" }],
  SUPPLIER: [{ value: "u-supplier", label: "Trần Minh Thư" }],
};

function draw(
  signers: Signer[],
  more: Partial<Parameters<typeof UploadSigningSection>[0]> = {},
) {
  const setSigners = vi.fn();
  const move = vi.fn();
  const peopleFor = vi.fn((party: Party) => PEOPLE[party]);
  renderWithApp(
    <UploadSigningSection
      signers={signers}
      setSigners={setSigners}
      move={move}
      peopleFor={peopleFor}
      roles={[]}
      problemOf={() => undefined}
      {...more}
    />,
  );
  return { setSigners, move, peopleFor };
}

const two: Signer[] = [
  { party: "BUYER", userId: "u-owner" },
  { party: "SUPPLIER", userId: "u-supplier" },
];

describe("UploadSigningSection", () => {
  it("warns when one person would sign alone", () => {
    draw([{ party: "BUYER", userId: "u-owner" }]);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Chỉ một người ký: hợp đồng có hiệu lực ngay khi người đó ký.",
    );
    expect(screen.getByTestId("signer-count")).toHaveTextContent("1/4");
  });

  it("gives no warning when two people sign", () => {
    draw(two);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByTestId("signer-count")).toHaveTextContent("2/4");
  });

  it("adds a buyer turn at the end and removes a turn", async () => {
    const { setSigners } = draw(two);
    await userEvent.click(screen.getByTestId("signer-add"));
    expect(setSigners).toHaveBeenLastCalledWith([
      ...two,
      { party: "BUYER", userId: "" },
    ]);
    const rows = screen.getAllByTestId("signer-row");
    await userEvent.click(
      within(rows[0]).getByRole("button", { name: "Bỏ người này" }),
    );
    expect(setSigners).toHaveBeenLastCalledWith([two[1]]);
  });

  it("moves a turn in the order", async () => {
    const { move } = draw(two);
    const rows = screen.getAllByTestId("signer-row");
    await userEvent.click(
      within(rows[0]).getByRole("button", { name: "Xuống" }),
    );
    expect(move).toHaveBeenCalledWith(0, 1);
  });

  it("offers each turn only the people of its side", async () => {
    const { peopleFor } = draw(two);
    expect(peopleFor).toHaveBeenCalledWith("BUYER", undefined);
    expect(peopleFor).toHaveBeenCalledWith("SUPPLIER", undefined);
    await userEvent.click(screen.getByRole("combobox", { name: "Người ký 2" }));
    const offered = await waitFor(() => {
      const options = [
        ...document.querySelectorAll(".ant-select-item-option"),
      ].map((node) => node.textContent);
      expect(options.length).toBeGreaterThan(0);
      return options;
    });
    expect(offered).toEqual(["Trần Minh Thư"]);
  });

  it("follows the template's fixed order: roles named, nothing added or moved", () => {
    const { peopleFor } = draw(two, {
      roles: ["CONTRACT_OWNER", "SUPPLIER"],
      templateId: "TPL_GOODS",
      templateName: "Mẫu cung cấp hàng hoá",
    });
    expect(screen.getByTestId("contract-template-picker")).toHaveTextContent(
      "Mẫu cung cấp hàng hoá",
    );
    expect(screen.getAllByTestId("signer-role")[0]).toHaveTextContent(
      "Chủ hợp đồng",
    );
    expect(screen.getByTestId("signer-add")).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Lên" })).toBeNull();
    expect(screen.queryByTestId("signer-count")).toBeNull();
    expect(screen.getAllByTestId("signer-role")[1]).toHaveTextContent(
      "Nhà cung cấp",
    );
    expect(peopleFor).toHaveBeenCalledWith("BUYER", "CONTRACT_OWNER");
    expect(peopleFor).toHaveBeenCalledWith("SUPPLIER", "SUPPLIER");
  });
});

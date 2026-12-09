import { describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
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
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByTestId("signer-count")).toHaveTextContent("1/4");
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

  it("offers each turn only the people of its side", () => {
    const { peopleFor } = draw(two);
    expect(peopleFor).toHaveBeenCalledWith("BUYER", undefined);
    expect(peopleFor).toHaveBeenCalledWith("SUPPLIER", undefined);
  });

  it("follows the template's fixed order: roles named, nothing added or moved", () => {
    const { peopleFor } = draw(two, {
      roles: ["CONTRACT_OWNER", "SUPPLIER_REP"],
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
    expect(peopleFor).toHaveBeenCalledWith("BUYER", "CONTRACT_OWNER");
  });
});

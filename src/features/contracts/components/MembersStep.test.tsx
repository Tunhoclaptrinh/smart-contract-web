import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithApp } from "@/test/render";
import { MembersStep } from "./MembersStep";

const props = {
  milestones: [],
  members: [{ userId: "u-owner", party: "BUYER" as const, duties: [] }],
  signers: [],
  problems: { members: {}, signers: {} },
  busy: false,
  onSubmit: () => undefined,
};

describe("members step: signing turns", () => {
  it("shows one turn per role of the template, in its order, with no way to add or reorder", () => {
    renderWithApp(
      <MembersStep
        {...props}
        signerRoles="SUPPLIER;FINANCE_APPROVER;CONTRACT_OWNER"
        templateName="Ba người ký"
      />,
    );
    const roles = screen
      .getAllByTestId("signer-role")
      .map((n) => n.textContent);
    expect(roles).toEqual([
      expect.stringContaining("Nhà cung cấp"),
      expect.stringContaining("Phê duyệt tài chính"),
      expect.stringContaining("Chủ hợp đồng"),
    ]);
    expect(screen.getByTestId("signer-count")).toHaveTextContent(
      '3 lượt ký theo mẫu "Ba người ký"',
    );
    expect(screen.queryByTestId("signer-up")).toBeNull();
  });

  it("an older draft without the template's order keeps free signers", () => {
    renderWithApp(<MembersStep {...props} />);
    expect(screen.queryByTestId("signer-role")).toBeNull();
    expect(screen.getByTestId("signer-add")).toBeEnabled();
  });
});

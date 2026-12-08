import { describe, expect, it, vi } from "vitest";
import { App as AntApp } from "antd";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithApp } from "@/test/render";
import { SupplierInvite } from "./SupplierInvite";

const supplier = {
  name: "Công ty TNHH Nội thất Minh Khang",
  taxCode: "0312345678",
};

describe("inviting a supplier with no account", () => {
  it("copies an invitation with the sign-up link and the tax code", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    renderWithApp(
      <AntApp>
        <SupplierInvite supplier={supplier} contractTitle="Thiết kế nội thất" />
      </AntApp>,
    );
    await user.click(screen.getByTestId("supplier-invite-copy"));
    const text = writeText.mock.calls[0][0] as string;
    expect(text).toContain("Công ty TNHH Nội thất Minh Khang");
    expect(text).toContain('"Thiết kế nội thất"');
    expect(text).toContain(`${window.location.origin}/register`);
    expect(text).toContain("mã số thuế 0312345678");
    expect(await screen.findByText(/Đã sao chép lời mời/)).toBeInTheDocument();
  });

  it("cannot copy an invitation without a tax code to register with", () => {
    renderWithApp(
      <AntApp>
        <SupplierInvite supplier={{ ...supplier, taxCode: "" }} />
      </AntApp>,
    );
    expect(screen.getByTestId("supplier-invite-copy")).toBeDisabled();
  });
});

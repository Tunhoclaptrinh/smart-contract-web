import { describe, expect, it, vi } from "vitest";
import { App as AntApp } from "antd";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithApp } from "@/test/render";
import { SupplierInvite } from "./SupplierInvite";

const supplier = {
  name: "Công ty TNHH Nội thất Minh Khang",
  taxCode: "0312345678",
  email: "ketoan@minhkhang.vn",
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

  it("writes the email to the contact given, and offers none without one", () => {
    const { unmount } = renderWithApp(
      <AntApp>
        <SupplierInvite supplier={supplier} />
      </AntApp>,
    );
    const href = screen
      .getByTestId("supplier-invite-mail")
      .getAttribute("href")!;
    expect(href.startsWith("mailto:ketoan%40minhkhang.vn?subject=")).toBe(true);
    expect(decodeURIComponent(href)).toContain("0312345678");
    unmount();
    renderWithApp(
      <AntApp>
        <SupplierInvite supplier={{ ...supplier, email: "" }} />
      </AntApp>,
    );
    expect(screen.queryByTestId("supplier-invite-mail")).toBeNull();
  });
});

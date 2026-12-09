import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { renderWithApp } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";
import PublicVerifyPage from "./PublicVerifyPage";

function renderGuestVerify() {
  return renderWithApp(
    <Routes>
      <Route path="/public/verify" element={<PublicVerifyPage />} />
      <Route path="/login" element={<p>Login route</p>} />
    </Routes>,
    { user: null, path: "/public/verify" },
  );
}

describe("PublicVerifyPage (guest unauthenticated route)", () => {
  it("disables submit until a valid 64-hex SHA-256 digest is entered", async () => {
    const user = userEvent.setup();
    renderGuestVerify();

    const submit = screen.getByTestId("public-verify-submit");
    expect(
      screen.queryByText("Kiểm tra một tệp bất kỳ"),
    ).not.toBeInTheDocument();
    expect(submit).toBeDisabled();

    await user.type(screen.getByTestId("public-verify-hash"), "abc");
    expect(submit).toBeDisabled();

    await user.clear(screen.getByTestId("public-verify-hash"));
    await user.type(screen.getByTestId("public-verify-hash"), "a".repeat(64));
    expect(submit).not.toBeDisabled();
  });

  it("queries GET /public/verify?hash=... and displays VALID result", async () => {
    const hash = "b".repeat(64);
    server.use(
      http.get("*/api/v1/public/verify", () =>
        ok({
          status: "VALID",
          sha256: hash,
          level: "SIMULATED",
          contractId: "c-200",
          documentId: "doc-200",
        }),
      ),
    );

    const user = userEvent.setup();
    renderGuestVerify();

    await user.type(screen.getByTestId("public-verify-hash"), hash);
    await user.click(screen.getByTestId("public-verify-submit"));

    expect(await screen.findByText(/Tài liệu khớp mã băm/)).toBeTruthy();
    expect(screen.getByText(/c-200/)).toBeTruthy();
  });

  it("displays UNKNOWN notice when hash matches no sealed document", async () => {
    const hash = "c".repeat(64);
    server.use(
      http.get("*/api/v1/public/verify", () =>
        ok({ status: "UNKNOWN", sha256: hash }),
      ),
    );

    const user = userEvent.setup();
    renderGuestVerify();

    await user.type(screen.getByTestId("public-verify-hash"), hash);
    await user.click(screen.getByTestId("public-verify-submit"));

    expect(
      await screen.findByText(/Không tìm thấy tài liệu khớp mã băm/),
    ).toBeTruthy();
  });

  it("displays INVALID warning when document fails integrity check", async () => {
    const hash = "d".repeat(64);
    server.use(
      http.get("*/api/v1/public/verify", () =>
        ok({ status: "INVALID", sha256: hash, reason: "DOCUMENT_CHANGED" }),
      ),
    );

    const user = userEvent.setup();
    renderGuestVerify();

    await user.type(screen.getByTestId("public-verify-hash"), hash);
    await user.click(screen.getByTestId("public-verify-submit"));

    expect(
      await screen.findByText(/Tài liệu không đạt kiểm tra toàn vẹn/),
    ).toBeTruthy();
  });

  it("displays error alert when API rejects invalid hash", async () => {
    const hash = "e".repeat(64);
    server.use(
      http.get("*/api/v1/public/verify", () => fail(400, "INVALID_HASH")),
    );

    const user = userEvent.setup();
    renderGuestVerify();

    await user.type(screen.getByTestId("public-verify-hash"), hash);
    await user.click(screen.getByTestId("public-verify-submit"));

    expect(
      await screen.findByText(/Mã băm SHA-256 phải gồm đúng 64 ký tự/),
    ).toBeTruthy();
  });
});

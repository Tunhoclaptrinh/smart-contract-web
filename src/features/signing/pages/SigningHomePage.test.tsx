import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Routes, Route } from "react-router-dom";
import { renderWithApp, testUser } from "@/test/render";
import { http, ok, fail, server } from "@/test/server";
import SigningHomePage from "./SigningHomePage";

function mount(permissions = ["signing:sign", "signing:verify"]) {
  server.use(
    http.get("*/api/v1/signing-sessions", () =>
      ok([
        {
          id: "S1",
          contractId: "C1",
          title: "Hợp đồng thiết bị",
          status: "IN_PROGRESS",
          nextSignerName: "Chu Văn An",
        },
      ]),
    ),
  );
  return renderWithApp(
    <Routes>
      <Route path="/signing" element={<SigningHomePage />} />
      <Route path="/signing/new" element={<div>create destination</div>} />
    </Routes>,
    { path: "/signing", user: testUser({ permissions }) },
  );
}
describe("signing sessions entry", () => {
  it("reads the session list from the backend", async () => {
    mount();
    expect(await screen.findByText("Hợp đồng thiết bị")).toBeInTheDocument();
    expect(screen.getByText("Chu Văn An")).toBeInTheDocument();
  });
  it("opens the create-session page", async () => {
    mount();
    await userEvent.click(screen.getByRole("button", { name: "Tạo phiên ký" }));
    expect(await screen.findByText("create destination")).toBeInTheDocument();
  });
  it("links a session to the sequence and verification", async () => {
    mount();
    await screen.findByText("Hợp đồng thiết bị");
    expect(
      screen.getByRole("link", { name: "Xem trình tự ký" }),
    ).toHaveAttribute("href", "/contracts/C1/signing");
    expect(
      screen.getByRole("link", { name: "Xác minh chữ ký" }),
    ).toHaveAttribute("href", "/verify/C1");
  });
  it("does not offer creation without signing permission", async () => {
    mount(["signing:verify"]);
    await screen.findByText("Hợp đồng thiết bị");
    expect(
      screen.queryByRole("button", { name: "Tạo phiên ký" }),
    ).not.toBeInTheDocument();
  });
  it("translates a forbidden list response", async () => {
    const { client } = mount();
    await screen.findByText("Hợp đồng thiết bị");
    server.use(
      http.get("*/api/v1/signing-sessions", () => fail(403, "FORBIDDEN")),
    );
    await client.invalidateQueries({ queryKey: ["signing", "sessions"] });
    expect(
      await screen.findByText(
        "Bạn chưa được cấp quyền thực hiện thao tác này.",
      ),
    ).toBeInTheDocument();
  });
});

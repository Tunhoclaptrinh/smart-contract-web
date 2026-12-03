import { beforeEach, describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Routes, Route } from "react-router-dom";
import { renderWithApp, testUser } from "@/test/render";
import { server, http, ok, fail } from "@/test/server";
import { CreateSigningSessionPage } from "./CreateSigningSessionPage";
function mount(page: React.ReactElement, route: string, path: string) {
  return renderWithApp(
    <Routes>
      <Route path={route} element={page} />
      <Route path="*" element={<div>destination</div>} />
    </Routes>,
    {
      path,
      user: testUser({ permissions: ["signing:sign", "contracts:read"] }),
    },
  );
}
describe("create signing session", () => {
  beforeEach(() =>
    server.use(
      http.get("*/api/v1/contracts", ({ request }) => {
        expect(
          JSON.parse(new URL(request.url).searchParams.get("filters") ?? "{}"),
        ).toEqual({ status: ["AGREED"] });
        return ok({
          items: [
            {
              id: "C1",
              code: "C1",
              title: "Hợp đồng đã thống nhất",
              valueVnd: "1000000",
              state: "AGREED",
            },
          ],
          total: 1,
          page: 1,
          pageSize: 10,
        });
      }),
    ),
  );
  it("lists only the server-filtered agreed contracts and explains creation", async () => {
    mount(<CreateSigningSessionPage />, "/signing/new", "/signing/new");
    expect(
      await screen.findByText("Hợp đồng đã thống nhất"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Phiên ký được tạo sau khi bạn xác nhận/),
    ).toBeInTheDocument();
  });
  it("opens the position editor from the selected contract", async () => {
    mount(<CreateSigningSessionPage />, "/signing/new", "/signing/new");
    const contractLink = await screen.findByRole("link", {
      name: "Đặt vị trí chữ ký",
    });
    expect(contractLink).toHaveAttribute(
      "href",
      "/contracts/C1/sign-positions",
    );
    await userEvent.click(contractLink);
    expect(await screen.findByText("destination")).toBeInTheDocument();
  });
  it("accepts a contract code and opens its position editor", async () => {
    mount(<CreateSigningSessionPage />, "/signing/new", "/signing/new");
    await userEvent.type(screen.getByLabelText("Mã hợp đồng"), "C2");
    await userEvent.click(
      screen.getAllByRole("button", { name: "Đặt vị trí chữ ký" })[0],
    );
    expect(await screen.findByText("destination")).toBeInTheDocument();
  });
  it("explains how to get ready when no agreed contract exists", async () => {
    server.use(
      http.get("*/api/v1/contracts", () =>
        ok({ items: [], total: 0, page: 1, pageSize: 10 }),
      ),
    );
    mount(<CreateSigningSessionPage />, "/signing/new", "/signing/new");
    expect(
      await screen.findByText(/Chưa có hợp đồng sẵn sàng/),
    ).toBeInTheDocument();
  });
  it("shows permission errors instead of inventing ready contracts", async () => {
    server.use(http.get("*/api/v1/contracts", () => fail(403, "FORBIDDEN")));
    mount(<CreateSigningSessionPage />, "/signing/new", "/signing/new");
    expect(
      await screen.findByText(
        "Bạn chưa được cấp quyền thực hiện thao tác này.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Hợp đồng đã thống nhất"),
    ).not.toBeInTheDocument();
  });
});

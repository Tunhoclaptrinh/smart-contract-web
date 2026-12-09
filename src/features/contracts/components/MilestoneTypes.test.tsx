import { describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "antd";
import { renderWithApp, testUser } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";
import type { MilestoneTypeRow } from "../types";
import { MilestoneTypesModal } from "./MilestoneTypes";

const row = (more: Partial<MilestoneTypeRow> = {}): MilestoneTypeRow => ({
  id: "R_GOODS_STD:INSTALLATION",
  version: 1,
  ruleSetId: "R_GOODS_STD",
  type: "INSTALLATION",
  name: "Lắp đặt",
  description: "Bên bán lắp đặt thiết bị tại nơi bên mua.",
  eventTypes: ["ACCEPTANCE"],
  latePenalty: true,
  offsetDays: 30,
  active: true,
  origin: "APP",
  organizationId: "B010",
  ...more,
});

const shared = row({
  id: "R_GOODS_STD:DELIVERY",
  type: "DELIVERY",
  name: "Giao hàng",
  origin: "SEED",
  organizationId: null,
});

function answer(rows: MilestoneTypeRow[]) {
  server.use(
    http.get("*/api/v1/templates/milestone-types", () =>
      ok({ milestoneTypes: rows }),
    ),
    http.get("*/api/v1/templates/evidence-types", () =>
      ok({ evidenceTypes: [] }),
    ),
  );
}

function open(permissions: string[] = [], onChanged = vi.fn()) {
  renderWithApp(
    <App>
      <MilestoneTypesModal
        ruleSetId="R_GOODS_STD"
        open
        canCreate
        canEdit
        onClose={() => {}}
        onChanged={onChanged}
      />
    </App>,
    { user: testUser({ permissions }) },
  );
  return onChanged;
}

const rowOf = async (name: string) =>
  (await screen.findByText(name)).closest("tr") as HTMLElement;

describe("MilestoneTypesModal", () => {
  it("lists the rule set's types and tags the company's own apart from the shared ones", async () => {
    answer([row(), shared]);
    open();
    const own = await rowOf("Lắp đặt");
    expect(within(own).getByText("INSTALLATION")).toBeInTheDocument();
    expect(within(own).getByTestId("owner-tag")).toBeInTheDocument();
    // Its own type opens for editing.
    expect(
      within(own).getByRole("button", { name: /Chỉnh sửa/ }),
    ).toBeInTheDocument();
    const seed = await rowOf("Giao hàng");
    // A shared type can be read and traced, never edited by a company.
    expect(
      within(seed).queryByRole("button", { name: /Chỉnh sửa/ }),
    ).toBeNull();
  });

  it("retires its own type at the version read and tells the page", async () => {
    let sent: unknown;
    answer([row()]);
    server.use(
      http.patch(
        "*/api/v1/templates/milestone-types/:id",
        async ({ request }) => {
          sent = await request.json();
          return ok(row({ active: false, version: 2 }));
        },
      ),
    );
    const onChanged = open();
    const own = await rowOf("Lắp đặt");
    await userEvent.click(
      within(own).getByRole("button", { name: /ngừng dùng/i }),
    );
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(sent).toEqual({ active: false, version: 1 });
  });

  it("says why when the service refuses the change", async () => {
    answer([row()]);
    server.use(
      http.patch("*/api/v1/templates/milestone-types/:id", () =>
        fail(409, "VERSION_CONFLICT"),
      ),
    );
    const onChanged = open();
    const own = await rowOf("Lắp đặt");
    await userEvent.click(
      within(own).getByRole("button", { name: /ngừng dùng/i }),
    );
    expect(
      await screen.findByText(/vừa được người khác sửa/),
    ).toBeInTheDocument();
    expect(onChanged).not.toHaveBeenCalled();
  });

  it("offers removal only for the company's own types added in the app, with the right", async () => {
    answer([row(), shared]);
    open(["milestone-templates:delete"]);
    const own = await rowOf("Lắp đặt");
    expect(
      within(own).getByRole("button", { name: /Xoá/ }),
    ).toBeInTheDocument();
    const seed = await rowOf("Giao hàng");
    expect(within(seed).queryByRole("button", { name: /Xoá/ })).toBeNull();
  });

  it("hides removal without the right", async () => {
    answer([row()]);
    open();
    const own = await rowOf("Lắp đặt");
    expect(within(own).queryByRole("button", { name: /Xoá/ })).toBeNull();
  });
});

describe("milestone types that fail to load", () => {
  it("says the read failed and reads again on retry, instead of an empty table", async () => {
    let calls = 0;
    server.use(
      http.get("*/api/v1/templates/milestone-types", () =>
        ++calls === 1
          ? fail(500, "INTERNAL_ERROR")
          : ok({ milestoneTypes: [shared] }),
      ),
      http.get("*/api/v1/templates/evidence-types", () =>
        ok({ evidenceTypes: [] }),
      ),
    );
    open();
    const alert = await screen.findByRole("alert");
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    await userEvent.setup().click(within(alert).getByRole("button"));
    expect(await screen.findByText("Giao hàng")).toBeInTheDocument();
  });
});

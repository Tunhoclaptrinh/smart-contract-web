import { App } from "antd";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderWithApp, testUser } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";
import i18n from "@/i18n";
import { LiveExceptionPanel } from "./LiveExceptionPanel";
const show = (permissions = ["exceptions:propose"]) =>
  renderWithApp(
    <App>
      <LiveExceptionPanel milestoneId="m-live" />
    </App>,
    { user: testUser({ permissions }) },
  );
async function fill() {
  await userEvent.type(
    screen.getByLabelText(i18n.t("restore.eventId", { ns: "milestones" })),
    "event-real",
  );
  await userEvent.type(
    screen.getByLabelText(i18n.t("restore.reason", { ns: "milestones" })),
    "Please review authorization",
  );
  await userEvent.click(
    screen.getByRole("button", {
      name: i18n.t("restore.proposeException", { ns: "milestones" }),
    }),
  );
}
describe("live exception proposal", () => {
  it("hides mutations when the matrix has no proposal grant", () => {
    show([]);
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });
  it("uses the actual execution endpoint and leaves the missing read model explicit", async () => {
    let body: unknown;
    server.use(
      http.post(
        "*/api/v1/milestones/m-live/exceptions",
        async ({ request }) => {
          body = await request.json();
          return ok({ id: "x-1" });
        },
      ),
    );
    show();
    await fill();
    await waitFor(() =>
      expect(
        screen.getByText(
          i18n.t("restore.exceptionSubmitted", { ns: "milestones" }),
        ),
      ).toBeVisible(),
    );
    expect(body).toEqual({
      eventId: "event-real",
      reason: "Please review authorization",
    });
    expect(
      screen.getByLabelText(i18n.t("restore.eventId", { ns: "milestones" })),
    ).toHaveValue("");
  });
  for (const status of [403, 409])
    it(`preserves a ${status} problem and the entered proposal for retry`, async () => {
      server.use(
        http.post("*/api/v1/milestones/m-live/exceptions", () =>
          fail(status, "EVENT_NOT_FOUND"),
        ),
      );
      show();
      await fill();
      await waitFor(() =>
        expect(
          screen.getByText(
            i18n.t(
              status === 403 ? "restore.permissionDenied" : "restore.conflict",
              { ns: "milestones" },
            ),
          ),
        ).toBeVisible(),
      );
      expect(
        screen.getByLabelText(i18n.t("restore.eventId", { ns: "milestones" })),
      ).toHaveValue("event-real");
    });
});

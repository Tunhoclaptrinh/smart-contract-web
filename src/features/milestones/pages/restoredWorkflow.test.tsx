import { screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { renderWithApp, testUser } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";
import i18n from "@/i18n";
import { contract, milestone } from "../test/fixtures";
import MilestoneDecisionPage from "./MilestoneDecisionPage";

// The /approvals screen is the payment-orders page (PaymentApprovalPage.test.tsx); the copied
// trace, event columns and replay frame belong to the decision page and are covered here.
for (const [mode, Page, path, route] of [
  [
    "decision",
    MilestoneDecisionPage,
    "/contracts/c-live/milestones/1/decision",
    "/contracts/:contractId/milestones/:milestoneNo/decision",
  ],
] as const) {
  const show = (permissions = ["contracts:read"]) =>
    renderWithApp(
      <Routes>
        <Route path={route} element={<Page />} />
        <Route
          path="/submissions/:milestoneId"
          element={<div>Existing evidence workspace</div>}
        />
      </Routes>,
      { path, user: testUser({ permissions }) },
    );
  const load = () =>
    server.use(
      http.get("*/api/v1/executions/c-live", () =>
        ok({ contract, milestones: [milestone] }),
      ),
      http.get("*/api/v1/milestones/m-live/acceptance-requests", () =>
        ok({
          canRequest: false,
          canDecline: false,
          requests: [
            {
              id: "acceptance-1",
              state: "OPEN",
              eventTypes: ["ACCEPTANCE"],
              note: "Biên bản đã sẵn sàng",
              requestedAt: "2026-10-05T01:00:00Z",
              respondBy: "2026-10-10",
              requestedBy: { id: "supplier", name: "Nhà cung cấp" },
            },
          ],
        }),
      ),
    );
  describe(`restored ${mode} workflow`, () => {
    it("requires matrix permission before making a request", () => {
      show([]);
      expect(screen.getByTestId("forbidden")).toBeVisible();
    });
    it("keeps the original panels and real journey without calling unavailable workflow endpoints", async () => {
      let obsoleteCalls = 0;
      load();
      server.use(
        http.all("*/api/v1/workflow/*", () => {
          obsoleteCalls++;
          return fail(404, "NOT_FOUND");
        }),
      );
      show();
      expect(await screen.findByTestId("milestone-journey")).toBeVisible();
      expect(await screen.findByTestId("acceptance-panel")).toHaveTextContent(
        "Biên bản đã sẵn sàng",
      );
      expect(
        screen.getAllByText(i18n.t("restore.unavailable", { ns: "milestones" }))
          .length,
      ).toBeGreaterThanOrEqual(2);
      expect(obsoleteCalls).toBe(0);
      expect(screen.queryByText("default")).not.toBeInTheDocument();
    });
    it("opens the copied trace, event columns, variables and disabled replay control", async () => {
      load();
      show();
      await screen.findByTestId("milestone-journey");
      await userEvent.click(
        within(screen.getByTestId("trace-details")).getByRole("button"),
      );
      expect(screen.getByTestId("replay-timeline")).toBeDisabled();
      await waitFor(() =>
        expect(
          screen.getByText(
            i18n.t("decisionLite.trace.variables", { ns: "milestones" }),
          ),
        ).toBeVisible(),
      );
      expect(screen.getAllByRole("columnheader").length).toBeGreaterThanOrEqual(
        5,
      );
    });
    it("keeps navigation to the existing working evidence/approval screen", async () => {
      load();
      show();
      await screen.findByTestId("milestone-journey");
      await userEvent.click(
        screen.getByRole("link", {
          name: i18n.t("openWorkspace", { ns: "execution" }),
        }),
      );
      expect(
        await screen.findByText("Existing evidence workspace"),
      ).toBeVisible();
    });
    it("offers retry for a real forbidden execution response", async () => {
      server.use(
        http.get("*/api/v1/executions/c-live", () => fail(403, "FORBIDDEN")),
      );
      show();
      expect(
        await screen.findByRole("button", {
          name: i18n.t("common.retry", { ns: "common" }),
        }),
      ).toBeVisible();
    });
  });
}

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { renderWithApp, testUser } from "@/test/render";
import { http, ok, server } from "@/test/server";
import i18n from "@/i18n";
import { contract, milestone, terms } from "../test/fixtures";
import ContractDetailPage from "./ContractDetailPage";

function load(rows = [milestone]) {
  server.use(
    http.get("*/api/v1/executions/c-live", () =>
      ok({ contract, milestones: rows }),
    ),
    http.get("*/api/v1/contracts/c-live", () => ok(terms)),
  );
}
const show = (
  path = "/execution/contracts/c-live",
  user = testUser({ permissions: ["contracts:read"] }),
) =>
  renderWithApp(
    <Routes>
      <Route
        path="/execution/contracts/:contractId"
        element={<ContractDetailPage />}
      />
    </Routes>,
    { path, user },
  );

describe("restored contract detail", () => {
  it("keeps all nine tabs, real parties, rule set and exact VND", async () => {
    load();
    show();
    await screen.findByTestId("milestone-item");
    expect(screen.getAllByRole("tab")).toHaveLength(9);
    expect(screen.getByText("Nova An")).toBeVisible();
    expect(screen.getByText("Phú Minh")).toBeVisible();
    await userEvent.click(
      within(screen.getByTestId("technical-details")).getByRole("button"),
    );
    expect(await screen.findByText(/R_SERVICE_STD/)).toBeInTheDocument();
    expect(
      screen.getAllByLabelText(/9\.007\.199\.254\.740\.993\s?₫/).length,
    ).toBeGreaterThan(0);
  });
  it("retains live search and the current completed/rejected filter semantics", async () => {
    load([
      milestone,
      {
        ...milestone,
        id: "m-2",
        sequence: 2,
        name: "Done",
        status: "COMPLETED",
      },
      {
        ...milestone,
        id: "m-3",
        sequence: 3,
        name: "Eligible",
        status: "ELIGIBLE_FOR_PAYMENT",
      },
    ]);
    show();
    await screen.findAllByTestId("milestone-item");
    const search =
      screen.getByTestId("milestone-search").querySelector("input") ??
      screen.getByTestId("milestone-search");
    await userEvent.type(search, "Eligible");
    expect(screen.getAllByTestId("milestone-item")).toHaveLength(1);
    await userEvent.clear(search);
    await userEvent.click(
      within(screen.getByTestId("milestone-filter")).getByText(
        new RegExp(i18n.t("filter.done", { ns: "execution" })),
      ),
    );
    expect(screen.getAllByTestId("milestone-item")).toHaveLength(1);
    expect(screen.getByText(/Done/)).toBeVisible();
  });
  it("expands the compact summary with the native keyboard button", async () => {
    load();
    show();
    await screen.findByTestId("waiting-on");
    const toggle = screen
      .getByTestId("milestone-head")
      .querySelector("button")!;
    toggle.focus();
    await userEvent.keyboard("{Enter}");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await userEvent.keyboard(" ");
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByTestId("waiting-on")).toBeVisible();
  });
  it("shows execution evidence, approvals and the next party with contracts:read", async () => {
    load([
      {
        ...milestone,
        pending: [
          ...milestone.pending,
          {
            key: "APPROVAL:CONTRACT_OWNER",
            kind: "APPROVAL",
            side: "BUYER",
            state: "WAITING",
            subject: "CONTRACT_OWNER",
          },
        ],
      },
    ]);
    let decisionReads = 0;
    server.use(
      http.get("*/api/v1/decisions/m-live", () => {
        decisionReads++;
        return new Response(null, { status: 403 });
      }),
    );
    show(
      undefined,
      testUser({
        role: "SUPPLIER",
        permissions: ["contracts:read", "evidence:submit"],
      }),
    );
    const card = await screen.findByTestId("milestone-item");
    expect(
      within(card).getByText(/Phê duyệt 0\/1|Approvals 0\/1/),
    ).toBeVisible();
    const next = within(card).getByTestId("waiting-on");
    expect(next).toHaveTextContent("Phú Minh");
    expect(next).toHaveTextContent(
      i18n.t("eventType.SERVICE_COMPLETED", { ns: "domain" }),
    );
    expect(within(card).getByTestId("milestone-action-submit")).toBeVisible();
    await userEvent.click(next);
    expect(
      await screen.findByRole("link", {
        name: i18n.t("pending.open", { ns: "milestones" }),
      }),
    ).toHaveAttribute("href", "/submissions/c-live/1");
    expect(decisionReads).toBe(0);
  });
  it("reads evidence only on the event tab and preserves its full table", async () => {
    load();
    let reads = 0;
    server.use(
      http.get("*/api/v1/milestones/m-live/evidence", () => {
        reads++;
        return ok([
          {
            id: "e-1",
            eventType: "SERVICE_COMPLETED",
            fileName: "Proof.pdf",
            sha256: "cd".repeat(32),
            submittedAt: "2026-12-01T01:00:00Z",
            verificationStatus: "UNVERIFIED",
          },
        ]);
      }),
    );
    show();
    await screen.findByTestId("milestone-item");
    expect(reads).toBe(0);
    await userEvent.click(
      screen.getByRole("tab", { name: /Hồ sơ & sự kiện|Records & events/ }),
    );
    expect(await screen.findByText("Proof.pdf")).toBeVisible();
    expect(screen.getAllByRole("columnheader")).toHaveLength(7);
  });
  it("keeps rule binding facts in the restored smart contract frame", async () => {
    load();
    show();
    await screen.findByTestId("milestone-item");
    await userEvent.click(
      screen.getByRole("tab", {
        name: i18n.t("detail.tabs.smart", { ns: "milestones" }),
      }),
    );
    expect(screen.getByTestId("smart-contract")).toHaveTextContent(
      "R_SERVICE_STD · 1.0.0",
    );
    expect(screen.getByTestId("smart-contract")).toHaveTextContent(
      contract.binding!.documentSha256,
    );
  });

  it("preserves the contextual guide drawer from the original contract screen", async () => {
    load();
    show();
    await screen.findByTestId("milestone-item");
    await userEvent.click(screen.getByTestId("page-guide"));
    const drawer = await screen.findByRole("dialog");
    expect(
      within(drawer).getByRole("link", {
        name: i18n.t("guide.openFull", { ns: "common" }),
      }),
    ).toHaveAttribute("href", "/guide/contracts");
  });
});

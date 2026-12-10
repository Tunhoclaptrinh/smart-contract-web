import { screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { renderWithApp, testUser } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";
import i18n from "@/i18n";
import { formatMoney } from "@/shared/lib/format";
import { contract, milestone } from "../test/fixtures";
import sample from "../test/decision-fixture.json";
import type { Evaluation, RuleSetVersion } from "../types";
import { capabilities } from "../legacyApi";
import MilestoneDecisionPage from "./MilestoneDecisionPage";
import ContractDetailPage from "./ContractDetailPage";

const translated = (key: string) => i18n.t(key, { ns: "milestones" });
const example = () => structuredClone(sample) as Evaluation;
const catalog = (evaluation: Evaluation): RuleSetVersion[] => [
  {
    ...evaluation.reproducibility.ruleSet,
    sha256: evaluation.reproducibility.ruleSet.sha256!,
    status: "PUBLISHED",
    createdAt: evaluation.evaluatedAt,
    publishedAt: evaluation.evaluatedAt,
    scopes: {
      DELIVERY: {
        milestoneType: "SERVICE_COMPLETED",
        rules: [
          {
            rule_id: evaluation.ruleId,
            priority: "70",
            condition_expression: "all_required_conditions_met == TRUE",
            decision: evaluation.decision,
            reason_code: evaluation.reasonCode,
            penalty_amount_formula: "0",
            payable_amount_formula: "planned_payment_vnd_mn",
            release_rule_code: "DELIVERY",
            active: "TRUE",
          },
        ],
      },
    },
  },
];
function load(evaluation = example()) {
  server.use(
    http.get("*/api/v1/executions/c-live", () =>
      ok({ contract, milestones: [milestone] }),
    ),
    http.get("*/api/v1/decisions/m-live", () => ok(evaluation)),
    http.get("*/api/v1/decisions/m-live/trace", () => ok(evaluation.trace)),
    http.get("*/api/v1/rule-sets", () => ok(catalog(evaluation))),
  );
}
const show = (
  permissions = ["contracts:read", "engine:read"],
  path = "/contracts/c-live/milestones/1/decision",
) =>
  renderWithApp(
    <Routes>
      <Route
        path="/contracts/:contractId/milestones/:milestoneNo/decision"
        element={<MilestoneDecisionPage />}
      />
      <Route
        path="/execution/contracts/:contractId"
        element={<ContractDetailPage />}
      />
    </Routes>,
    { path, user: testUser({ permissions }) },
  );

async function openTrace() {
  await userEvent.click(
    within(screen.getByTestId("trace-details")).getByRole("button"),
  );
}

describe("live stored decisions", () => {
  it.each(["RELEASE", "HOLD", "PENALTY"] as const)(
    "displays the server %s, complete VND, rules, confidence and legal warning",
    async (decision) => {
      const evaluation = example();
      evaluation.decision = decision;
      if (decision === "HOLD") {
        evaluation.reasonCode = "OPEN_DISPUTE";
        evaluation.amounts.payableVnd = "0";
        evaluation.paysOut = false;
        evaluation.milestoneStatus = "ON_HOLD";
      }
      if (decision === "PENALTY") {
        evaluation.amounts.payableVnd = "9007199254740989";
        evaluation.amounts.penaltyVnd = "4";
        evaluation.legalWarning = true;
        evaluation.trace.penalty = { exact: "7/2" };
      }
      load(evaluation);
      const post = vi.fn(() => fail(500, "WEB_MUST_NOT_EVALUATE"));
      server.use(http.post("*/api/v1/evaluations", post));
      show();
      const heading = await screen.findByRole("heading", {
        name: i18n.t(`decision.${decision}`, { ns: "domain" }),
      });
      expect(heading).toHaveAttribute("data-decision", decision);
      expect(
        screen.getAllByText(formatMoney(evaluation.amounts.plannedVnd, "full"))
          .length,
      ).toBeGreaterThan(0);
      expect(
        screen.getAllByText(formatMoney(evaluation.amounts.payableVnd, "full"))
          .length,
      ).toBeGreaterThan(0);
      expect(
        await screen.findByText(evaluation.reproducibility.ruleSet.sha256!),
      ).toBeVisible();
      expect(screen.getByText("1.0.0")).toBeVisible();
      await userEvent.click(
        screen.getByRole("button", {
          name: i18n.t("decisionLite.rules.showAll", {
            ns: "milestones",
            count: 1,
          }),
        }),
      );
      expect(screen.getAllByRole("columnheader").length).toBeGreaterThanOrEqual(
        7,
      );
      await userEvent.click(
        within(screen.getByTestId("technical-details")).getByRole("button"),
      );
      await waitFor(() => expect(screen.getByText("0.95")).toBeVisible());
      expect(
        screen.getByText(evaluation.reproducibility.factsSha256),
      ).toBeVisible();
      expect(
        screen.getByText(evaluation.reproducibility.decisionSha256),
      ).toBeVisible();
      if (evaluation.legalWarning)
        expect(
          screen.getByText(translated("liveDecision.legalWarning")),
        ).toBeVisible();
      await openTrace();
      await waitFor(() =>
        expect(screen.getByText("planned_payment_vnd_mn")).toBeVisible(),
      );
      expect(screen.getByText("event-proof")).toBeVisible();
      expect(screen.getByTestId("replay-timeline")).toBeDisabled();
      expect(post).not.toHaveBeenCalled();
    },
  );

  it("treats only DECISION_NOT_FOUND as not yet evaluated", async () => {
    load();
    server.use(
      http.get("*/api/v1/decisions/m-live", () =>
        fail(404, "DECISION_NOT_FOUND"),
      ),
    );
    show();
    expect(
      (await screen.findAllByText(translated("liveDecision.notEvaluated")))
        .length,
    ).toBeGreaterThan(0);
    expect(
      screen.queryByRole("heading", {
        name: i18n.t("decision.HOLD", { ns: "domain" }),
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(translated("liveDecision.failed")),
    ).not.toBeInTheDocument();
  });

  it("does not turn an unrelated 404 into an ungraded milestone", async () => {
    load();
    server.use(
      http.get("*/api/v1/decisions/m-live", () => fail(404, "OTHER_NOT_FOUND")),
    );
    show();
    expect(
      await screen.findByText(translated("liveDecision.failed")),
    ).toBeVisible();
    expect(
      screen.queryByText(translated("liveDecision.notEvaluated")),
    ).not.toBeInTheDocument();
  });

  it("shows a translated 403 response", async () => {
    load();
    server.use(
      http.get("*/api/v1/decisions/m-live", () =>
        fail(403, "PERMISSION_DENIED"),
      ),
    );
    show();
    expect(
      await screen.findByText(translated("restore.permissionDenied")),
    ).toBeVisible();
  });

  it("shows a temporary error for 503 and retries the read", async () => {
    load();
    let offline = true;
    server.use(
      http.get("*/api/v1/decisions/m-live", () =>
        offline ? fail(503, "STORAGE_UNAVAILABLE") : ok(example()),
      ),
    );
    show();
    expect(
      await screen.findByText(translated("liveDecision.temporary")),
    ).toBeVisible();
    offline = false;
    await userEvent.click(
      screen.getByRole("button", {
        name: i18n.t("common.retry", { ns: "common" }),
      }),
    );
    expect(
      await screen.findByRole("heading", {
        name: i18n.t("decision.RELEASE", { ns: "domain" }),
      }),
    ).toBeVisible();
  });

  it("does not send decision reads without engine:read", async () => {
    load();
    const called = vi.fn(() => ok(example()));
    server.use(http.get("*/api/v1/decisions/m-live", called));
    show(["contracts:read"]);
    expect(await screen.findByTestId("milestone-journey")).toBeVisible();
    expect(
      screen.getAllByText(translated("restore.permissionDenied")).length,
    ).toBeGreaterThan(0);
    expect(called).not.toHaveBeenCalled();
  });

  it("uses the execution milestone ID unchanged", async () => {
    load();
    const received: string[] = [];
    server.use(
      http.get("*/api/v1/executions/c-live", () =>
        ok({
          contract,
          milestones: [{ ...milestone, id: "execution-milestone-37" }],
        }),
      ),
      http.get("*/api/v1/decisions/:id", ({ params }) => {
        received.push(String(params.id));
        return fail(404, "DECISION_NOT_FOUND");
      }),
    );
    show();
    await screen.findAllByText(translated("liveDecision.notEvaluated"));
    expect(received).toEqual(["execution-milestone-37"]);
  });

  it("keeps the evaluation readable when trace fails and offers retry", async () => {
    load();
    server.use(
      http.get("*/api/v1/decisions/m-live/trace", () =>
        fail(503, "STORAGE_UNAVAILABLE"),
      ),
    );
    show();
    expect(
      await screen.findByRole("heading", {
        name: i18n.t("decision.RELEASE", { ns: "domain" }),
      }),
    ).toBeVisible();
    expect(
      await screen.findByText(translated("liveDecision.temporary")),
    ).toBeVisible();
  });

  it("rejects a mixed trace instead of displaying another evaluation's variables", async () => {
    load();
    const trace = example().trace;
    trace.variables.planned_payment_vnd_mn = "1";
    server.use(http.get("*/api/v1/decisions/m-live/trace", () => ok(trace)));
    show();
    await screen.findByRole("heading", {
      name: i18n.t("decision.RELEASE", { ns: "domain" }),
    });
    await openTrace();
    await waitFor(() =>
      expect(
        screen.getByText(translated("liveDecision.changed")),
      ).toBeVisible(),
    );
    expect(
      screen.queryByText("planned_payment_vnd_mn"),
    ).not.toBeInTheDocument();
  });

  it("shows the latest reason in the summary and opens the full decision journey", async () => {
    load();
    server.use(
      http.get("*/api/v1/contracts/c-live", () => fail(404, "NOT_FOUND")),
      http.get("*/api/v1/executions/c-live/lifecycle", () =>
        fail(404, "NOT_FOUND"),
      ),
    );
    show(undefined, "/execution/contracts/c-live");
    const item = await screen.findByTestId("milestone-item");
    expect(
      await within(item).findByText(
        i18n.t("reason.ALL_CONDITIONS_MET", { ns: "domain" }),
      ),
    ).toBeVisible();
    await userEvent.click(within(item).getByTestId("milestone-trace"));
    await waitFor(() =>
      expect(screen.getByTestId("milestone-journey")).toHaveTextContent(
        i18n.t("decision.RELEASE", { ns: "domain" }),
      ),
    );
  });

  it("only unlocks the decision capability", () => {
    expect(capabilities.decisionDetail).toBe(true);
    expect(
      Object.entries(capabilities)
        .filter(([name]) => name !== "decisionDetail")
        .every(([, enabled]) => enabled === false),
    ).toBe(true);
  });
});

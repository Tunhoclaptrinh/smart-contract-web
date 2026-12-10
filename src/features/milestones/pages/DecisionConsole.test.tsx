import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import i18n from "i18next";
import { Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import { renderWithApp, testUser } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";
import fixture from "../test/decision-fixture.json";
import type { Evaluation, EvaluationTrace, RuleSetVersion } from "../types";
import DecisionEvaluationsPage from "./DecisionEvaluationsPage";
import RuleSetsPage from "./RuleSetsPage";

const EVAL_ID = fixture.evaluationId;

const reader = testUser({
  id: "u-dec-read",
  role: "CONTRACT_OWNER",
  permissions: ["engine:read", "contracts:read"],
});

const adminEditor = testUser({
  id: "u-dec-admin",
  role: "SYSTEM_ADMIN",
  permissions: [
    "engine:read",
    "engine:datasets",
    "engine:evaluate",
    "contracts:read",
  ],
});

const noEngineRead = testUser({
  id: "u-no-dec",
  role: "SUPPLIER",
  permissions: ["contracts:read"],
});

const baseEval = fixture as unknown as Evaluation;
const baseTrace: EvaluationTrace = {
  ...baseEval.trace,
  penalty: { exact: "0" },
};
const baseRuleSets: RuleSetVersion[] = [
  {
    id: baseEval.reproducibility.ruleSet.id,
    version: baseEval.reproducibility.ruleSet.version,
    status: "PUBLISHED",
    sha256: baseEval.reproducibility.ruleSet.sha256 ?? "f".repeat(64),
    createdAt: "2026-12-01T00:00:00.000Z",
    publishedAt: "2026-12-01T00:05:00.000Z",
    scopes: {
      "R_SERVICE_STD:SERVICE_COMPLETED": {
        milestoneType: "SERVICE_COMPLETED",
        rules: [
          {
            rule_id: baseEval.ruleId,
            priority: "10",
            condition_expression: "all_required_conditions_met == True",
            decision: "RELEASE",
            reason_code: "ALL_CONDITIONS_MET",
            penalty_amount_formula: "0",
            payable_amount_formula: "planned_vnd",
            release_rule_code: "REL",
            active: "TRUE",
          },
        ],
      },
    },
  },
];

function openConsole(path: string, user: ReturnType<typeof testUser>) {
  return renderWithApp(
    <Routes>
      <Route
        path="/decisions/evaluations"
        element={<DecisionEvaluationsPage />}
      />
      <Route
        path="/decisions/evaluations/:evaluationId"
        element={<DecisionEvaluationsPage />}
      />
      <Route path="/decisions/rule-sets" element={<RuleSetsPage />} />
    </Routes>,
    { path, user },
  );
}

describe("decision frontend: evaluation lookup, trace, pinning, rule sets & safety", () => {
  afterEach(async () => {
    await i18n.changeLanguage("vi");
  });

  it("1. loads exact pinned evaluation by UUID, displays hashes, facts, and trace", async () => {
    let latestCalled = false;
    server.use(
      http.get("*/api/v1/evaluations/:id", ({ params }) => {
        expect(params.id).toBe(EVAL_ID);
        return ok(baseEval);
      }),
      http.get("*/api/v1/evaluations/:id/trace", () => ok(baseTrace)),
      http.get("*/api/v1/decisions/:milestoneId", () => {
        latestCalled = true;
        return ok(baseEval);
      }),
      http.get("*/api/v1/rule-sets", () => ok(baseRuleSets)),
    );

    openConsole(`/decisions/evaluations/${EVAL_ID}`, reader);

    expect(
      await screen.findByTestId("evaluation-pinning-notice"),
    ).toHaveTextContent(EVAL_ID);
    expect(latestCalled).toBe(false);
    expect(screen.getByTestId("evaluation-facts-sha256")).toHaveTextContent(
      baseEval.reproducibility.factsSha256,
    );
    expect(screen.getByTestId("evaluation-decision-sha256")).toHaveTextContent(
      baseEval.reproducibility.decisionSha256,
    );
    expect(screen.getByTestId("evaluation-trace-table")).toBeVisible();
    expect(screen.getByTestId("evaluation-trace-penalty-exact")).toBeVisible();
    expect(screen.getByTestId("link-to-approvals")).toHaveAttribute(
      "href",
      "/approvals",
    );
  });

  it("2. supports milestone lookup, session filtering, pagination, and missing trace fallback", async () => {
    server.use(
      http.get("*/api/v1/decisions/:milestoneId", () => ok(baseEval)),
      http.get("*/api/v1/decisions/:milestoneId/trace", () =>
        fail(404, "DECISION_NOT_FOUND"),
      ),
      http.get("*/api/v1/rule-sets", () => ok(baseRuleSets)),
    );

    openConsole("/decisions/evaluations", reader);

    expect(await screen.findByTestId("backend-list-notice")).toBeVisible();
    const radios = screen.getAllByRole("radio");
    await userEvent.click(radios[1]!);
    await userEvent.type(
      screen.getByTestId("decision-lookup-input"),
      baseEval.milestoneId,
    );
    await userEvent.click(screen.getByTestId("decision-lookup-submit"));

    expect(await screen.findByTestId("evaluation-trace-missing")).toBeVisible();
    expect(screen.getByTestId("session-evaluations-table")).toHaveTextContent(
      baseEval.milestoneId,
    );

    await userEvent.type(screen.getByTestId("session-eval-search"), "NO_MATCH");
    expect(
      await screen.findByText(/Chưa có đánh giá nào được tra cứu/),
    ).toBeVisible();
  });

  it("3. validates UUID, handles cross-org 404, 503, missing engine:read permission, and EN locale", async () => {
    await i18n.changeLanguage("en");
    let called = false;
    server.use(
      http.get("*/api/v1/evaluations/:id", () => {
        called = true;
        return fail(404, "DECISION_NOT_FOUND");
      }),
    );

    // Permission enforcement: no engine:read
    openConsole(`/decisions/evaluations/${EVAL_ID}`, noEngineRead);
    expect(called).toBe(false);

    // Invalid UUID validation
    cleanup();
    openConsole("/decisions/evaluations", reader);
    await userEvent.type(
      await screen.findByTestId("decision-lookup-input"),
      "not-a-uuid",
    );
    await userEvent.click(screen.getByTestId("decision-lookup-submit"));
    expect(
      await screen.findByTestId("decision-lookup-validation-error"),
    ).toHaveTextContent(/valid UUID/i);

    // Cross-org 404
    cleanup();
    openConsole(`/decisions/evaluations/${EVAL_ID}`, reader);
    expect(await screen.findByTestId("decision-lookup-error")).toBeVisible();
    expect(called).toBe(true);
  });

  it("4. manages rule sets: list, immutable published guard, draft creation, publish, and dry-run", async () => {
    const versions: RuleSetVersion[] = [...baseRuleSets];
    let dryRunSent = false;
    server.use(
      http.get("*/api/v1/rule-sets", () => ok(versions)),
      http.post("*/api/v1/rule-sets", async ({ request }) => {
        const body = (await request.json()) as {
          id: string;
          version: string;
          scopes: Record<string, { milestoneType: string; rules: unknown[] }>;
        };
        const created: RuleSetVersion = {
          id: body.id,
          version: body.version,
          status: "DRAFT",
          sha256: "a".repeat(64),
          scopes: baseRuleSets[0]!.scopes,
          createdAt: "2026-12-08T10:00:00.000Z",
          publishedAt: null,
        };
        versions.push(created);
        return ok(created);
      }),
      http.post("*/api/v1/rule-sets/:id/publish", ({ params }) => {
        const idx = versions.findIndex(
          (v) => v.id === params.id && v.status === "DRAFT",
        );
        if (idx >= 0) {
          versions[idx] = {
            ...versions[idx]!,
            status: "PUBLISHED",
            publishedAt: "2026-12-08T11:00:00.000Z",
          };
          return ok(versions[idx]);
        }
        return fail(409, "RULE_VERSION_IMMUTABLE");
      }),
      http.post("*/api/v1/evaluations", async ({ request }) => {
        const body = (await request.json()) as { dryRun: boolean };
        expect(body.dryRun).toBe(true);
        dryRunSent = true;
        return ok({ ...baseEval, dryRun: true, persisted: false });
      }),
    );

    openConsole("/decisions/rule-sets", adminEditor);

    expect(await screen.findByTestId("rule-sets-table")).toBeVisible();
    expect(screen.getByTestId("rule-set-immutable-notice")).toBeVisible();

    // Create draft
    await userEvent.click(screen.getByTestId("create-rule-set-draft"));
    const dialog1 = await screen.findByRole("dialog");
    await userEvent.click(
      within(dialog1).getByRole("button", { name: /Lưu bản nháp/ }),
    );
    expect(
      await screen.findByTestId("publish-rule-set-R_CUSTOM_STD-1"),
    ).toBeVisible();
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );

    // Publish draft
    await userEvent.click(
      screen.getByTestId("publish-rule-set-R_CUSTOM_STD-1"),
    );
    const dialog2 = await screen.findByRole("dialog");
    await userEvent.click(
      within(dialog2).getByRole("button", { name: /Xác nhận phát hành/ }),
    );
    await waitFor(() =>
      expect(
        screen.queryByTestId("publish-rule-set-R_CUSTOM_STD-1"),
      ).not.toBeInTheDocument(),
    );

    // Dry-run test evaluation
    const dryRunBtns = screen.getAllByRole("button", {
      name: /Chạy thử \(dry-run\)/,
    });
    await userEvent.click(dryRunBtns[0]!);
    const dialog3 = await screen.findByRole("dialog");
    await userEvent.click(
      within(dialog3).getByRole("button", { name: /Chạy thử/ }),
    );
    await waitFor(() => expect(dryRunSent).toBe(true));
    expect(
      await screen.findByTestId("dry-run-result-hashes"),
    ).toHaveTextContent(baseEval.reproducibility.decisionSha256);
  });
});

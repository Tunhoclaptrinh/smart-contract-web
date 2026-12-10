import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

it("uses live data on the usual TV4 development port", async () => {
  vi.stubGlobal("window", { location: new URL("http://127.0.0.1:5183") });
  vi.stubEnv("DEV", true);
  vi.stubEnv("VITE_TV4_DEPENDENCY_FIXTURES", undefined);
  vi.stubEnv("VITE_TV4_WORKFLOW_DEMO", undefined);

  const { tv4DependencyFixtures, tv4WorkflowDemo } =
    await import("./dependencyFixtures");

  expect(tv4DependencyFixtures).toBe(false);
  expect(tv4WorkflowDemo).toBe(false);
});

it("enables the workflow demo when explicitly requested in development", async () => {
  vi.stubEnv("DEV", true);
  vi.stubEnv("VITE_TV4_DEPENDENCY_FIXTURES", undefined);
  vi.stubEnv("VITE_TV4_WORKFLOW_DEMO", "1");

  const { tv4WorkflowDemo } = await import("./dependencyFixtures");

  expect(tv4WorkflowDemo).toBe(true);
});

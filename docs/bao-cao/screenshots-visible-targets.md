# Fix screenshot pointer targets for clipped tabs

Target: `core/screenshots-visible-targets` → `base`. No application code changes.

A visible Ant Design tab can be missed by the scenario runner: unconditional `scrollIntoView` changes a clipped navigation container, and the component resets that native scroll before the pointer event arrives. Coordinates measured before the reset point at another element or outside the viewport.

The runner now tests whether the requested element is already under a candidate point. It keeps such elements in place. If scrolling is needed, it waits for two animation frames and measures again. A covered/offscreen target stays retryable; it never clicks an unrelated element. Scenario syntax, assertions and timeouts are unchanged.

Validation: `pnpm test src/test/screenshots.test.ts --maxWorkers=1` (5/5, included in CI); typecheck, lint, format and 111 existing tests on origin/base (116 total including the regression suite). Real Chrome scenarios of restored contract tabs passed at 1280/390 px, vi/en (fixtures for BTL, isolated legacy reference database). No merges. Feature branches contain no scripts/ changes.

Replay uses this runner from its separate worktree until this core fix is reviewed and synced to main. Scenario artifacts and comparison tables belong to the two feature branches.

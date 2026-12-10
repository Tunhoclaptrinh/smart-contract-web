# TV5 — Phase 2.20: Decision Frontend Report

- **Branch**: `feat/tv5-decision-frontend`
- **Worktree**: `~/Documents/btl/worktrees/tv5-decision-frontend`
- **Base Commit**: `cd9c934877ae14cfd197643f3be554089353feee`
- **Backend OpenAPI Reference**: `~/Documents/btl/worktrees/tv5-decision-event-hashes/service/openapi.yaml`

## 1. Preflight Gap Analysis

| Area | Existing on `main` | Phase 2.20 Implementation |
|---|---|---|
| Milestone Decision View (`/contracts/:contractId/milestones/:milestoneNo/decision`) | `MilestoneDecisionPage.tsx`, `DecisionBanner.tsx`, `AmountsPanel.tsx`, `ConditionsPanel.tsx`, `RulesPanel.tsx`, `DecisionTrace.tsx`, `VariablesPanel.tsx` | Preserved and reused directly (`factsSha256`, `decisionSha256`, trace, variables, amounts) |
| Exact Evaluation Lookup & Pinning (`/decisions/evaluations/:evaluationId`) | Missing (`api.ts` only had `getLatestDecision` / `getLatestDecisionTrace`) | Added `getEvaluationById`, `getEvaluationTrace`, and `DecisionEvaluationsPage.tsx` with UUID validation, pinning notice, never substituting latest |
| Global Evaluation List (`GET /evaluations`) | Not exposed by Decision OpenAPI | Explicitly surfaced honest backend-capability notice; added session evaluation history table with search, decision filter, and pagination (`PAGE_SIZE=10`) |
| Rule Set Management (`/decisions/rule-sets`) | Read-only `listRuleSets` only | Added `createRuleSet`, `publishRuleSet`, `evaluateMilestone` (`dryRun: true`) and `RuleSetsPage.tsx` with immutable `PUBLISHED` guard, draft creation, publish, and dry-run test |
| Payment Frontend Integration (PR #86) | Separate worktree `tv5-payment-frontend` (`198d7f36`) | Kept PR #86 Payment Frontend files untouched; preserved `MILESTONE_ID_VERIFIED = false`; added navigation link from pinned Evaluation Detail to `/approvals` |

## 2. Backend API Mapping

All calls go through `/api/v1` via `platform` (`src/features/milestones/api.ts`):
- `GET /evaluations/{evaluationId}` (`engine:read`)
- `GET /evaluations/{evaluationId}/trace` (`engine:read`)
- `GET /decisions/{milestoneId}` (`engine:read`)
- `GET /decisions/{milestoneId}/trace` (`engine:read`)
- `POST /evaluations` with `dryRun: true` (`engine:evaluate`)
- `GET /rule-sets` (`engine:read`)
- `POST /rule-sets` (`engine:datasets`)
- `POST /rule-sets/{id}/publish` (`engine:datasets`)

## 3. Verification Results

- `pnpm typecheck` (`tsc -b --noEmit`): **passed**
- `pnpm lint`: **passed**
- `pnpm format:check`: **passed**
- `pnpm test` (`vitest run`): **106 / 106 test files passed, 746 / 746 tests passed** (including `DecisionConsole.test.tsx` 4/4 and `rbac-coverage.test.tsx` 30/30)
- `pnpm build` (`tsc -b && vite build`): **passed**
- `pnpm check:budget`: **passed** (`index-D3Kv3C46.js` 85.79 kB raw / 83.19 kB gzip, within 95 kB budget)
- `pnpm check:base`: **passed** (0 base files modified)
- Mobile layout check (`src/features/quality/mobile-layout.mjs` at `390x844`):
  - `/decisions/evaluations`: `overflowPx: 0`, `siderHidden: true`, `errorBoundary: false` ([decisions-evaluations-390.png](file:///Users/nguyentrongtruong/Documents/btl/worktrees/tv5-decision-frontend/docs/kich-ban/anh/decisions-evaluations-390.png))
  - `/decisions/rule-sets`: `overflowPx: 0`, `siderHidden: true`, `errorBoundary: false` ([decisions-rule-sets-390.png](file:///Users/nguyentrongtruong/Documents/btl/worktrees/tv5-decision-frontend/docs/kich-ban/anh/decisions-rule-sets-390.png))

## 4. Remaining Dependencies & Mock vs Gateway Notes

- **Missing backend list endpoint**: Decision service OpenAPI does not yet expose `GET /evaluations` for paginated org-wide evaluation listing; `/decisions/evaluations` documents this and provides exact UUID + milestone lookup plus session-scoped filtering/pagination.
- **Milestone ID alignment**: `MILESTONE_ID_VERIFIED = false` remains preserved in `paymentOrders.ts`.
- All tests and mobile screenshots ran against isolated MSW / `mobile-layout.mjs` stubs (no live Gateway mutations).

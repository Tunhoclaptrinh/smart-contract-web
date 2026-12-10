# TV5 — Phase 2.19: Payment Frontend Report

- **Branch**: `feat/tv5-payment-frontend`
- **Worktree**: `~/Documents/btl/worktrees/tv5-payment-frontend`
- **Backend References**:
  - Phase 2.17 (`feat/tv5-payment-recovery`, `a5ab8f4181a06ca7421ff42e30cccfa509ef3d3e`)
  - Phase 2.18 (`feat/tv5-payment-payos`, `dc20c8eb2c1031b8ca67ed3db8302495aa9d574b`)

## 1. Preflight Gap Analysis

| Area | Status before Phase 2.19 | Phase 2.19 Action |
|---|---|---|
| Payment Order List (`/approvals`) | Basic list without search, status filter, or pagination | Added `milestoneId` search, `status` filter (`ALL`/`APPROVED`/`SENT`/`PENDING`/`FAILED`), clear filters button, total count, `Pagination` (`limit=10`), and `placeholderData` |
| Payment Order Detail (`/approvals?order=<id>`) | Showed order summary and disabled legacy `retry-payment-delivery` | Added `<BankTransferPanel order={data} />` showing separate Order / S4 Reservation / Bank Transfer / Provider (`SIMULATOR` / `PAYOS`) status tags, pinned Decision evaluation ID, and masked beneficiary info |
| Create Payment Order (`/approvals/:contractId/:milestoneNo`) | Already implemented with `Idempotency-Key`, confirmation modal, and `MILESTONE_ID_VERIFIED = false` guard | Preserved unchanged; all 6 tests in `PaymentApprovalCreate.test.tsx` remain passing |
| Bank Transfer Dispatch, Reconcile, Retry & History | Missing | Implemented `getBankTransfer`, `getBankTransferHistory`, `sendBankTransfer`, `reconcileBankTransfer`, `retryBankTransfer`, `reconcilePaymentOrder` and full UI workflow in `BankTransferPanel.tsx` |
| Recovery & Ambiguous Timeout UX | Missing | Implemented `ORDER_NOT_CONFIRMED` S4 reconcile flow, `UPSTREAM_TIMEOUT` ambiguous warning (no false failure/success claim), `RETRYING` & `MANUAL_RECONCILIATION_REQUIRED` alerts |
| Beneficiary Privacy & Secret Safety | Missing | Implemented `maskAccountNumber` (`******6789` / `****`); no payOS credentials or direct payOS API calls exist in frontend |
| Upstream Dependency (`MILESTONE_ID_VERIFIED`) | `false` (`MS0412` vs `<contractId>:<sequence>`) | Preserved `MILESTONE_ID_VERIFIED = false` per upstream contract |

## 2. Backend API & Error Code Mapping

All endpoints are called through `platform` (`/api/v1` gateway prefix) in `src/features/milestones/paymentOrders.ts`:

- `GET /payment-orders` (`milestoneId`, `status`, `page`, `limit`)
- `GET /payment-orders/{orderId}`
- `POST /payment-orders` (`Idempotency-Key` header)
- `POST /payment-orders/{orderId}/reconcile` (S4 `CONFIRMATION_PENDING` reconciliation)
- `GET /payment-orders/{orderId}/bank-transfers`
- `GET /payment-orders/{orderId}/bank-transfers/history`
- `POST /payment-orders/{orderId}/bank-transfers`
- `POST /payment-orders/{orderId}/bank-transfers/reconcile`
- `POST /payment-orders/{orderId}/bank-transfers/retry`

Handled error codes in `src/features/milestones/locales/{vi,en}.json`:
`TRANSFER_NOT_FOUND`, `ORDER_NOT_CONFIRMED`, `TRANSFER_ALREADY_SETTLED`, `TRANSFER_ALREADY_FAILED`, `TRANSFER_IN_PROGRESS`, `PAYOUT_IN_PROGRESS`, `LIVE_PAYOUT_DISABLED`, `BENEFICIARY_SNAPSHOT_MISSING`, `BENEFICIARY_NOT_VERIFIED`, `INVALID_BENEFICIARY_BANK`, `INSUFFICIENT_PAYOUT_BALANCE`, `PAYOS_SIGNATURE_INVALID`, `PAYOS_REQUEST_REJECTED`, `UPSTREAM_TIMEOUT`, `UPSTREAM_UNAVAILABLE`, `RECORD_NOT_FOUND`, `FORBIDDEN`.

## 3. Permission & Authorization Mapping

- Route & navigation: `payments:transfer` (`withPermission`, `ROUTE_PERMISSIONS`, `<Can>`).
- Dispatch / reconcile / retry actions: requires both `usePermission("payments:transfer")` and `actor.role === "FINANCE_APPROVER"` (`canDispatch`). Unauthorized actors see `bank-transfer-unauthorized` alert and no dispatch controls.
- Cross-organization `404 RECORD_NOT_FOUND` and `403 FORBIDDEN` are surfaced via `LoadError` / localized error messages.

## 4. Verification Results

- `pnpm typecheck` (`tsc -b --noEmit`): **passed**
- `pnpm lint`: **passed**
- `pnpm format:check`: **passed**
- `pnpm test` (`vitest run`): **106 / 106 test files passed, 748 / 748 tests passed** (including `paymentOrders.test.ts`, `PaymentApprovalPage.test.tsx`, `PaymentApprovalCreate.test.tsx`, and `BankTransferFlow.test.tsx`)
- `pnpm build` (`tsc -b && vite build`): **passed**
- `pnpm check:budget`: **passed** (`index-C2kDHFbF.js` 82.86 kB gzip, under 95 kB budget)
- `pnpm check:base`: **passed** (0 base files modified)
- `CHROME_BIN="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" MOBILE_ROUTES="/approvals" MOBILE_SCREENSHOT_DIR="docs/kich-ban/anh" node src/features/quality/mobile-layout.mjs`: **passed** (`clientWidth: 390`, `scrollWidth: 390`, `overflowPx: 0`, `tinyButtons: []`, `siderHidden: true`, `errorBoundary: false`, screenshot `docs/kich-ban/anh/approvals-390.png`)

## 5. Mock vs Live / Gateway Notes

- `LIVE_PAYOUT_ENABLED=false` by default on backend; UI shows simulated mode notice for `SIMULATOR` and live-payout warning for `PAYOS`.
- Frontend never communicates with `api-merchant.payos.vn` directly and stores no payOS keys or secrets.
- Account numbers are masked via `maskAccountNumber` before display.

import { ApiError as HttpError } from "@scw/api-client";
import { platform } from "@/shared/api/platform";

/** Payment order as `btl-backend-payment/service/openapi.yaml` defines it (money: whole VND string). */
export type PaymentOrderStatus = "APPROVED" | "SENT" | "PENDING" | "FAILED";

export interface PaymentOrder {
  id: string;
  version: number;
  createdAt: string;
  updatedAt: string;
  organizationId: string;
  createdBy: string;
  members: { userId: string; side?: "BUYER" | "SUPPLIER"; duty?: string }[];
  contractId: string;
  milestoneId: string;
  amountVnd: string;
  decision: {
    evaluationId: string;
    decision: "RELEASE" | "PENALTY";
    decisionSha256: string;
  };
  status: PaymentOrderStatus;
}

export interface PaymentOrderPage {
  items: PaymentOrder[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export function listPaymentOrders(
  query: {
    milestoneId?: string;
    status?: PaymentOrderStatus;
    page?: number;
    limit?: number;
  } = {},
  signal?: AbortSignal,
) {
  const params = new URLSearchParams();
  if (query.milestoneId) params.set("milestoneId", query.milestoneId);
  if (query.status) params.set("status", query.status);
  params.set("page", String(query.page ?? 1));
  params.set("limit", String(query.limit ?? 20));
  return platform.get<PaymentOrderPage>(`/payment-orders?${params}`, signal);
}

export const getPaymentOrder = (id: string, signal?: AbortSignal) =>
  platform.get<PaymentOrder>(
    `/payment-orders/${encodeURIComponent(id)}`,
    signal,
  );

/**
 * Creates the payment order of a milestone. The body names the milestone only; amount, decision and
 * members come from execution and decision. `idempotencyKey` is required by the API: keep one key
 * per intent, so a repeated click returns the stored answer instead of a second order.
 */
export const createPaymentOrder = (
  milestoneId: string,
  idempotencyKey: string,
) =>
  platform.request<PaymentOrder>("/payment-orders", {
    method: "POST",
    body: JSON.stringify({ milestoneId }),
    headers: { "Idempotency-Key": idempotencyKey },
  });

/** A fresh key in the form the API accepts (`^[\w.:-]{8,128}$`). */
export const newIdempotencyKey = () => `pay-${crypto.randomUUID()}`;

/** Error code of a failed call: the API's business code, or `NETWORK` when it never answered. */
export function errorCodeOf(error: unknown): string {
  if (error instanceof HttpError) return error.code;
  return "NETWORK";
}

/** `COLLECTED` is a paid payOS QR: money reached the TV5 channel, NOT the supplier. */
export type BankTransferStatus =
  "PENDING" | "PROCESSING" | "SETTLED" | "FAILED" | "COLLECTED";
/** `PAYOS` is the retired payout provider: it labels historical records only. */
export type BankProviderName = "SIMULATOR" | "PAYOS" | "PAYOS_QR";
export type RecoveryStatus =
  "IDLE" | "RETRYING" | "MANUAL_RECONCILIATION_REQUIRED" | "RECOVERED";

export interface TransferAttempt {
  number: number;
  actorId: string;
  at: string;
  outcome: string;
}

export interface BankTransfer {
  id: string;
  orderId: string;
  organizationId?: string;
  transferId?: string | null;
  amountVnd: string;
  status: BankTransferStatus;
  attempts: number;
  reference: string | null;
  error?: string | null;
  history: TransferAttempt[];
  createdAt?: string;
  updatedAt?: string;
  provider?: BankProviderName;
  providerPayoutId?: string | null;
  providerTransactionId?: string | null;
  approvalState?: string | null;
  transactionState?: string | null;
  providerReference?: string | null;
  recoveryAttempts?: number;
  recoveryStatus?: RecoveryStatus;
  manualReconciliationRequired?: boolean;
  nextRetryAt?: string | null;
  lastRecoveryError?: string | null;
  maskedBeneficiaryAccount?: string | null;
  beneficiaryName?: string | null;
  beneficiaryBankBin?: string | null;
}

/** A payOS QR collection (provider `PAYOS_QR`). It is never a payout to the supplier. */
export interface QrCollection extends BankTransfer {
  provider: "PAYOS_QR";
  orderCode: number;
  paymentLinkId: string | null;
  checkoutUrl: string | null;
  qrCode: string | null;
  collectionStatus: string | null;
  collectionExpiresAt?: string | null;
  paidAmountVnd?: string | null;
  paidAt?: string | null;
  supplierPaid: false;
  notice: "QR_COLLECTION_ONLY_NOT_SUPPLIER_PAYOUT";
}

export interface CollectionMode {
  mode: "QR" | "SIMULATOR";
  /** QR collection is available (alone, or beside the simulator when `simulator` is also true). */
  qr?: boolean;
  simulator?: boolean;
  supplierPayout: false;
}

/**
 * Which settlement UI an order gets. With both available, the first money instruction wins: an
 * existing QR keeps the QR panel, an existing simulator transfer keeps the payout panel, and an
 * order with neither offers both.
 */
export function settlementView(
  mode: CollectionMode | undefined,
  intent: { provider?: BankProviderName } | null | undefined,
): "QR" | "PAYOUT" | "BOTH" {
  if (!mode) return "PAYOUT";
  const qr = mode.qr ?? mode.mode === "QR";
  const simulator = mode.simulator ?? mode.mode !== "QR";
  if (qr && !simulator) return "QR";
  if (!qr) return "PAYOUT";
  if (intent?.provider === "PAYOS_QR") return "QR";
  return intent ? "PAYOUT" : "BOTH";
}

export interface BankTransferHistory {
  orderId: string;
  transferId: string | null;
  attempts: TransferAttempt[];
}

export const reconcilePaymentOrder = (id: string) =>
  platform.request<PaymentOrder>(
    `/payment-orders/${encodeURIComponent(id)}/reconcile`,
    { method: "POST" },
  );

export async function getBankTransfer(
  orderId: string,
  signal?: AbortSignal,
): Promise<BankTransfer | null> {
  try {
    return await platform.get<BankTransfer>(
      `/payment-orders/${encodeURIComponent(orderId)}/bank-transfers`,
      signal,
    );
  } catch (error) {
    if (isTransferNotFound(error)) return null;
    throw error;
  }
}

export const getBankTransferHistory = (orderId: string, signal?: AbortSignal) =>
  platform.get<BankTransferHistory>(
    `/payment-orders/${encodeURIComponent(orderId)}/bank-transfers/history`,
    signal,
  );

export const sendBankTransfer = (orderId: string) =>
  platform.request<BankTransfer>(
    `/payment-orders/${encodeURIComponent(orderId)}/bank-transfers`,
    { method: "POST" },
  );

export const reconcileBankTransfer = (orderId: string) =>
  platform.request<BankTransfer>(
    `/payment-orders/${encodeURIComponent(orderId)}/bank-transfers/reconcile`,
    { method: "POST" },
  );

export const retryBankTransfer = (orderId: string) =>
  platform.request<BankTransfer>(
    `/payment-orders/${encodeURIComponent(orderId)}/bank-transfers/retry`,
    { method: "POST" },
  );

/** Masks a bank account number to at most the last 4 characters. */
export function maskAccountNumber(account?: string | null): string {
  if (!account) return "—";
  const trimmed = account.trim();
  if (trimmed.length <= 4) return "****";
  return `${"*".repeat(trimmed.length - 4)}${trimmed.slice(-4)}`;
}

export const isTimeoutError = (error: unknown) =>
  error instanceof HttpError &&
  (error.status === 504 || error.code === "UPSTREAM_TIMEOUT");

export const isTransferNotFound = (error: unknown) =>
  error instanceof HttpError &&
  error.status === 404 &&
  error.code === "TRANSFER_NOT_FOUND";

/** The backend answered that execution or decision cannot confirm the milestone yet. */
export const isUpstreamUnavailable = (error: unknown) =>
  error instanceof HttpError && error.status === 503;

const qrBase = (orderId: string) =>
  `/payment-orders/${encodeURIComponent(orderId)}/qr-collection`;

export const getCollectionMode = (orderId: string, signal?: AbortSignal) =>
  platform.get<CollectionMode>(`${qrBase(orderId)}/mode`, signal);

export async function getQrCollection(
  orderId: string,
  signal?: AbortSignal,
): Promise<QrCollection | null> {
  try {
    return await platform.get<QrCollection>(qrBase(orderId), signal);
  } catch (error) {
    if (isTransferNotFound(error)) return null;
    throw error;
  }
}

export const createQrCollection = (orderId: string) =>
  platform.request<QrCollection>(qrBase(orderId), { method: "POST" });

export const reconcileQrCollection = (orderId: string) =>
  platform.request<QrCollection>(`${qrBase(orderId)}/reconcile`, {
    method: "POST",
  });

export const cancelQrCollection = (orderId: string) =>
  platform.request<QrCollection>(`${qrBase(orderId)}/cancel`, {
    method: "POST",
  });

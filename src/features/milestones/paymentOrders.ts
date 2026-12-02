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

/**
 * Whether the milestone id execution returns (`Milestone.id`) is known to be the id payment takes
 * in `POST /payment-orders`. It is not: payment's code says execution builds `<contractId>:<sequence>`,
 * the web's execution contract and the sample data use ids such as `MS0412`, and execution has no
 * implementation to settle it. Until it is confirmed, no order is created from a milestone id the
 * screen was handed, and none is ever built by joining the contract id and the sequence.
 */
export const MILESTONE_ID_VERIFIED = false;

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

/** The backend answered that execution or decision cannot confirm the milestone yet. */
export const isUpstreamUnavailable = (error: unknown) =>
  error instanceof HttpError && error.status === 503;

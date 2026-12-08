import { describe, expect, it } from "vitest";
import { fail, http, ok, server } from "@/test/server";
import {
  createPaymentOrder,
  errorCodeOf,
  getPaymentOrder,
  isUpstreamUnavailable,
  listPaymentOrders,
  newIdempotencyKey,
} from "./paymentOrders";

describe("payment order API", () => {
  it("passes the execution milestone identifier through without rebuilding it", async () => {
    const milestoneId = "B010-2026-0001:1";
    let body: unknown;
    server.use(
      http.post("*/api/v1/payment-orders", async ({ request }) => {
        body = await request.json();
        return ok({ id: "o1", milestoneId }, { status: 201 });
      }),
    );
    expect(
      await createPaymentOrder(milestoneId, "pay-key-12345678"),
    ).toMatchObject({ milestoneId });
    expect(body).toEqual({ milestoneId });
  });

  it("makes idempotency keys the API accepts, one per call", () => {
    const a = newIdempotencyKey();
    expect(a).toMatch(/^[\w.:-]{8,128}$/);
    expect(newIdempotencyKey()).not.toBe(a);
  });

  it("sends the key in the Idempotency-Key header and the milestone alone in the body", async () => {
    let seen: { key: string | null; body: unknown } | null = null;
    server.use(
      http.post("*/api/v1/payment-orders", async ({ request }) => {
        seen = {
          key: request.headers.get("idempotency-key"),
          body: await request.json(),
        };
        return ok({ id: "o1" }, { status: 201 });
      }),
    );
    await createPaymentOrder("MS0412", "pay-key-12345678");
    expect(seen).toEqual({
      key: "pay-key-12345678",
      body: { milestoneId: "MS0412" },
    });
  });

  it("reads one order by its own id from the official endpoint, id escaped", async () => {
    let url = "";
    server.use(
      http.get("*/api/v1/payment-orders/:id", ({ request }) => {
        url = new URL(request.url).pathname;
        return ok({ id: "a/b" });
      }),
    );
    await getPaymentOrder("a/b");
    expect(url).toBe("/api/v1/payment-orders/a%2Fb");
  });

  it("lists with the milestone and the page in the query", async () => {
    let query = "";
    server.use(
      http.get("*/api/v1/payment-orders", ({ request }) => {
        query = new URL(request.url).search;
        return ok({ items: [], total: 0, page: 1, limit: 1, totalPages: 0 });
      }),
    );
    await listPaymentOrders({ milestoneId: "MS0412", limit: 1 });
    expect(new URLSearchParams(query).get("milestoneId")).toBe("MS0412");
    expect(new URLSearchParams(query).get("limit")).toBe("1");
  });

  it("tells a 503 from other failures and never exposes a raw status as the code", async () => {
    server.use(
      http.post("*/api/v1/payment-orders", () =>
        fail(503, "UPSTREAM_UNAVAILABLE"),
      ),
    );
    const error = await createPaymentOrder("MS0412", "pay-key-12345678").catch(
      (e: unknown) => e,
    );
    expect(isUpstreamUnavailable(error)).toBe(true);
    expect(errorCodeOf(error)).toBe("UPSTREAM_UNAVAILABLE");
    expect(errorCodeOf(new TypeError("fetch failed"))).toBe("NETWORK");
    expect(isUpstreamUnavailable(new Error("x"))).toBe(false);
  });
});

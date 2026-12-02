import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { testUser } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";
import { execution, openMilestone, order, page } from "./paymentTestKit";

// The creation flow is wired but locked until execution and payment agree on the milestone id.
// These tests turn the lock off to prove the flow itself is right once they do.
vi.mock("../paymentOrders", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../paymentOrders")>()),
  MILESTONE_ID_VERIFIED: true,
}));

/** The confirmation dialog's own button: the page has a button of the same name behind it. */
async function confirmCreate() {
  const dialog = await screen.findByRole("dialog");
  await userEvent.click(
    within(dialog).getByRole("button", { name: /^Lập lệnh chi$/ }),
  );
}

describe("payment approval: creating the order (milestone id confirmed)", () => {
  it("creates the order with an Idempotency-Key only after the confirmation", async () => {
    execution();
    const sent: { key: string | null; body: unknown }[] = [];
    let created = false;
    server.use(
      http.get("*/api/v1/payment-orders", () =>
        ok(page(...(created ? [order] : []))),
      ),
      http.post("*/api/v1/payment-orders", async ({ request }) => {
        sent.push({
          key: request.headers.get("idempotency-key"),
          body: await request.json(),
        });
        created = true;
        return ok(order, { status: 201 });
      }),
    );
    openMilestone();
    await userEvent.click(await screen.findByTestId("create-payment-order"));
    expect(sent).toHaveLength(0);
    await confirmCreate();
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].key).toMatch(/^[\w.:-]{8,128}$/);
    // The body names the milestone execution gave; amount and decision never come from the browser.
    expect(sent[0].body).toEqual({ milestoneId: "MS0412" });
    expect(
      await screen.findByTestId("payment-instruction"),
    ).toBeInTheDocument();
  });

  it("shows the 503 as an error, creates nothing and reuses the key on the next try", async () => {
    execution();
    const keys: (string | null)[] = [];
    let answer: "down" | "up" = "down";
    server.use(
      http.get("*/api/v1/payment-orders", () => ok(page())),
      http.post("*/api/v1/payment-orders", ({ request }) => {
        keys.push(request.headers.get("idempotency-key"));
        return answer === "down"
          ? fail(503, "UPSTREAM_UNAVAILABLE")
          : ok(order, { status: 201 });
      }),
    );
    openMilestone();
    await userEvent.click(await screen.findByTestId("create-payment-order"));
    await confirmCreate();
    const alert = await screen.findByTestId("payment-create-error");
    expect(alert).toHaveTextContent(/Không có lệnh chi nào được tạo/);
    expect(alert).not.toHaveTextContent("UPSTREAM_UNAVAILABLE");
    // No fake success: no order panel and no approved state.
    expect(screen.queryByTestId("payment-instruction")).not.toBeInTheDocument();
    answer = "up";
    await userEvent.click(screen.getByTestId("create-payment-order"));
    await confirmCreate();
    await waitFor(() => expect(keys).toHaveLength(2));
    expect(keys[1]).toBe(keys[0]);
  });

  it("sends one request for one confirmation even when the confirm button is hit twice", async () => {
    execution();
    let posts = 0;
    server.use(
      http.get("*/api/v1/payment-orders", () => ok(page())),
      http.post("*/api/v1/payment-orders", async () => {
        posts += 1;
        await new Promise((resolve) => setTimeout(resolve, 150));
        return ok(order, { status: 201 });
      }),
    );
    openMilestone();
    await userEvent.click(await screen.findByTestId("create-payment-order"));
    const dialog = await screen.findByRole("dialog");
    const confirm = within(dialog).getByRole("button", {
      name: /^Lập lệnh chi$/,
    });
    await userEvent.dblClick(confirm);
    await waitFor(() => expect(posts).toBeGreaterThan(0));
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(posts).toBe(1);
  });

  it("answers a business refusal with its translated text and no order", async () => {
    execution();
    server.use(
      http.get("*/api/v1/payment-orders", () => ok(page())),
      http.post("*/api/v1/payment-orders", () =>
        fail(409, "DECISION_NOT_PAYABLE"),
      ),
    );
    openMilestone();
    await userEvent.click(await screen.findByTestId("create-payment-order"));
    await confirmCreate();
    const alert = await screen.findByTestId("payment-create-error");
    expect(alert).toHaveTextContent(/không cho phép chi tiền/);
    expect(alert).not.toHaveTextContent("DECISION_NOT_PAYABLE");
    expect(screen.queryByTestId("payment-instruction")).not.toBeInTheDocument();
  });

  it("keeps the vote buttons from creating an order even when creation is open", async () => {
    execution();
    let posts = 0;
    server.use(
      http.get("*/api/v1/payment-orders", () => ok(page())),
      http.post("*/api/v1/payment-orders", () => {
        posts += 1;
        return ok(order, { status: 201 });
      }),
    );
    openMilestone();
    await screen.findByTestId("create-payment-order");
    for (const id of ["approve-payment", "vote-reject", "vote-request-info"]) {
      expect(screen.getByTestId(id)).toBeDisabled();
      await userEvent.click(screen.getByTestId(id));
    }
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(posts).toBe(0);
  });

  it("disables creation for someone whose role lacks payments:transfer", async () => {
    execution();
    openMilestone(testUser({ permissions: ["contracts:read"] }));
    await waitFor(() =>
      expect(screen.queryByTestId("milestone-journey")).not.toBeInTheDocument(),
    );
    expect(
      screen.queryByTestId("create-payment-order"),
    ).not.toBeInTheDocument();
  });
});

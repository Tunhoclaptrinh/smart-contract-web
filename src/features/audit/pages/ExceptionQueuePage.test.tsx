import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import i18next from "i18next";
import { beforeEach, describe, expect, it } from "vitest";
import { formatMoney } from "@/shared/lib/format";
import { renderWithApp, testUser } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";
import { exceptionQueuePath } from "../api";
import ExceptionQueuePage from "./ExceptionQueuePage";

const endpoint = "*/api/v1/exceptions";
const amount = "9007199254740993";
const row = {
  contract: {
    id: "c-demo",
    code: "SCW-EX-01",
    title: "Storage contract",
    origin: "SEED",
    buyer: { name: "Buyer North" },
    supplier: { name: "Supplier South" },
  },
  milestone: {
    id: "m-demo",
    sequence: 2,
    name: "Handover",
    plannedVnd: amount,
  },
  state: "PROPOSED",
  reasonCode: "UNAUTHORIZED_EVENT",
  candidates: [
    { id: "event-1", eventType: "DELIVERY", documentId: "DOC-EX-99" },
  ],
  requests: [
    {
      id: "request-1",
      eventId: "event-1",
      reason: "Uploaded by the wrong party",
      status: "PROPOSED",
      proposedBy: { userId: "owner", name: "Demo owner" },
    },
  ],
};
const response = {
  items: [row],
  total: 41,
  scopeTotal: 41,
  page: 1,
  limit: 20,
  totalPages: 3,
  facets: {
    state: [
      { value: "OPEN", count: 18 },
      { value: "PROPOSED", count: 21 },
      { value: "DECIDED", count: 2 },
    ],
  },
};
const open = () =>
  renderWithApp(<ExceptionQueuePage />, {
    user: testUser({ permissions: ["exceptions:read", "contracts:read"] }),
  });

beforeEach(async () => {
  await i18next.changeLanguage("en");
});

describe("exception queue", () => {
  it("omits state for All and encodes the trimmed server search", () => {
    expect(exceptionQueuePath(1, "ALL", " ")).toBe(
      "/exceptions?page=1&limit=20",
    );
    const url = new URL(
      exceptionQueuePath(3, "DECIDED", "  A&B  "),
      "http://localhost",
    );
    expect(Object.fromEntries(url.searchParams)).toEqual({
      page: "3",
      limit: "20",
      state: "DECIDED",
      search: "A&B",
    });
  });

  it("shows execution data, tab totals and the per-milestone action", async () => {
    server.use(http.get(endpoint, () => ok(response)));
    open();
    expect(await screen.findByText("DOC-EX-99")).toBeVisible();
    expect(screen.getByText("Uploaded by the wrong party")).toBeVisible();
    expect(screen.getByText(formatMoney(amount))).toBeVisible();
    expect(
      screen.getByRole("tab", { name: "Pending review (21)" }),
    ).toBeVisible();
    expect(
      screen.getByRole("link", { name: /open the trace and act/i }),
    ).toHaveAttribute(
      "href",
      "/contracts/c-demo/milestones/2/decision#exceptions",
    );
  });

  it("uses server pagination, state and search, resetting the page on filter changes", async () => {
    const queries: URLSearchParams[] = [];
    server.use(
      http.get(endpoint, ({ request }) => {
        const params = new URL(request.url).searchParams;
        queries.push(params);
        return ok({ ...response, page: Number(params.get("page")) });
      }),
    );
    const { container } = open();
    await screen.findByText("DOC-EX-99");
    const next = container.querySelector<HTMLButtonElement>(
      ".ant-pagination-next button",
    );
    if (!next) throw new Error("The table did not render a next-page button");
    await userEvent.click(next);
    await waitFor(() => expect(queries.at(-1)?.get("page")).toBe("2"));
    await userEvent.click(
      await screen.findByRole("tab", { name: "Pending review (21)" }),
    );
    await waitFor(() =>
      expect(queries.at(-1)?.toString()).toBe("page=1&limit=20&state=PROPOSED"),
    );
    fireEvent.change(
      screen.getByRole("textbox", { name: "Search evidence exceptions" }),
      { target: { value: "Buyer & Co" } },
    );
    await waitFor(() =>
      expect(queries.at(-1)?.get("search")).toBe("Buyer & Co"),
    );
    await userEvent.click(await screen.findByRole("tab", { name: /all.*41/i }));
    await waitFor(() => expect(queries.at(-1)?.has("state")).toBe(false));
  });

  it("shows a useful empty state after the API returns no matches", async () => {
    server.use(
      http.get(endpoint, () =>
        ok({ ...response, items: [], total: 0, totalPages: 1 }),
      ),
    );
    open();
    await screen.findByTestId("exception-queue");
    expect(
      await screen.findByText("No matching milestone exceptions"),
    ).toBeVisible();
    expect(screen.getByRole("tab", { name: "Decided (2)" })).toBeVisible();
  });

  it("retains the milestone route while the aggregate endpoint is unavailable", async () => {
    server.use(http.get(endpoint, () => fail(404, "NOT_FOUND")));
    open();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The exception queue is not available yet",
    );
    expect(
      screen.getByRole("link", { name: "Open contracts in execution" }),
    ).toHaveAttribute("href", "/execution/contracts");
  });

  it("can recover an API error through retry", async () => {
    let calls = 0;
    server.use(
      http.get(endpoint, () =>
        ++calls === 1 ? fail(503, "UPSTREAM_UNAVAILABLE") : ok(response),
      ),
    );
    open();
    await userEvent.click(
      await screen.findByRole("button", { name: "Try again" }),
    );
    expect(await screen.findByText("DOC-EX-99")).toBeVisible();
  });

  it("blocks the screen without the read permission", () => {
    renderWithApp(<ExceptionQueuePage />);
    expect(screen.getByTestId("forbidden")).toBeInTheDocument();
    expect(
      screen.queryByRole("textbox", { name: "Search evidence exceptions" }),
    ).not.toBeInTheDocument();
  });
});

import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import i18next from "i18next";
import { beforeEach, expect, it, vi } from "vitest";
import { renderWithApp, testUser } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";
import ActivityLogPage from "./ActivityLogPage";

const { downloadBlob } = vi.hoisted(() => ({ downloadBlob: vi.fn() }));
vi.mock("@scw/ui", async (original) => ({
  ...(await original<typeof import("@scw/ui")>()),
  downloadBlob,
}));

const read = "audit-entries:read";
const exportCsv = "audit:export";
const auditor = testUser({ role: "AUDITOR", permissions: [read, exportCsv] });

beforeEach(async () => {
  await i18next.changeLanguage("en");
  downloadBlob.mockClear();
  server.use(
    http.get("/api/v1/audit-entries", () => ok({ items: [], total: 0 })),
  );
});

it("downloads the server CSV for the selected journal source", async () => {
  let query: string | null = null;
  server.use(
    http.get("/api/v1/audit-entries/export", ({ request }) => {
      query = new URL(request.url).search;
      return new Response("source,action\r\ndecision,decision.made\r\n", {
        headers: { "content-type": "text/csv" },
      });
    }),
  );
  renderWithApp(<ActivityLogPage />, { user: auditor });
  await userEvent.click(
    screen.getByRole("combobox", { name: "Source service" }),
  );
  await userEvent.click(await screen.findByText("decision"));
  await userEvent.click(screen.getByRole("button", { name: "Download CSV" }));
  expect(await screen.findByText("CSV download started.")).toBeVisible();
  expect(query).toBe("?source=decision");
  expect(downloadBlob).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ type: "text/csv" }),
    "audit-entries.csv",
  );
  // Fetch and jsdom can expose different Blob constructors; verify the actual CSV bytes.
  const [csv] = downloadBlob.mock.calls[0] as [Blob, string];
  expect(await csv.text()).toBe("source,action\r\ndecision,decision.made\r\n");
});

it("disables export for a journal reader without export permission", async () => {
  const attempt = vi.fn(() => fail(403, "PERMISSION_DENIED"));
  server.use(http.get("/api/v1/audit-entries/export", attempt));
  renderWithApp(<ActivityLogPage />, {
    user: testUser({ role: "ADMIN_AUDITOR", permissions: [read] }),
  });
  const button = screen.getByRole("button", { name: "Download CSV" });
  expect(button).toBeDisabled();
  await userEvent.click(button);
  expect(attempt).not.toHaveBeenCalled();
});

it("keeps the journal visible when the API rejects a report above its limit", async () => {
  server.use(
    http.get("/api/v1/audit-entries/export", () =>
      fail(413, "EXPORT_TOO_LARGE"),
    ),
  );
  renderWithApp(<ActivityLogPage />, { user: auditor });
  await userEvent.click(screen.getByRole("button", { name: "Download CSV" }));
  expect(
    await screen.findByText(
      "The CSV exceeds 10,000 records. Filter by source and try again.",
    ),
  ).toBeVisible();
  expect(screen.getByRole("heading", { name: "Audit journal" })).toBeVisible();
  expect(downloadBlob).not.toHaveBeenCalled();
});

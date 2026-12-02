import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderWithApp, testUser } from "@/test/render";
import { http, ok, server } from "@/test/server";
import IntegrityPage from "./IntegrityPage";

describe("integrity dashboard", () => {
  it("renders a chain, shows its anchor, and checks again on demand", async () => {
    let checks = 0;
    server.use(
      http.get("*/api/v1/audit/verify", () => {
        checks++;
        return ok({
          chains: [
            {
              source: "identity",
              ok: true,
              sealed: 1,
              unsealed: 7,
              head: null,
              firstBroken: null,
              anchor: "MATCH",
            },
          ],
        });
      }),
      http.get("*/api/v1/audit/anchors", () =>
        ok({
          items: [
            {
              id: "a-1",
              createdAt: "2026-12-01T00:00:00Z",
              heads: [
                {
                  source: "execution",
                  seq: 1,
                  hash: "ab123",
                  merkleRoot: "cd123",
                },
              ],
            },
          ],
          total: 1,
        }),
      ),
    );
    renderWithApp(<IntegrityPage />, {
      user: testUser({
        role: "AUDITOR",
        permissions: ["audit-entries:verify", "anchors:read"],
      }),
    });

    expect(await screen.findByText("identity")).toBeInTheDocument();
    expect(screen.getByText("7")).toBeInTheDocument();
    expect(await screen.findByText("execution")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("integrity-rerun"));
    await waitFor(() => expect(checks).toBe(2));
  });

  it("blocks users without verification permission", () => {
    renderWithApp(<IntegrityPage />);
    expect(screen.getByTestId("forbidden")).toBeInTheDocument();
    expect(screen.queryByTestId("integrity-rerun")).not.toBeInTheDocument();
  });
});

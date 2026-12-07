import { fireEvent, screen, waitFor } from "@testing-library/react";
import i18next from "i18next";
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
              head: { seq: 1, hash: "hash-fixture-chain-head" },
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
    expect(
      screen.getByText(i18next.t("audit:integrity.attestation.none")),
    ).toBeInTheDocument();
    expect(screen.getByText("7")).toBeInTheDocument();
    expect(
      screen.queryByText("hash-fixture-chain-head"),
    ).not.toBeInTheDocument();
    const summary = screen.getByText(
      i18next.t("audit:tv6.workspace.chainMetadata"),
    );
    fireEvent.click(summary);
    expect(summary.closest("[role='button']")).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(
      await screen.findByText("hash-fixture-chain-head"),
    ).toBeInTheDocument();
    expect(await screen.findByText("execution")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("integrity-rerun"));
    await waitFor(() => expect(checks).toBe(2));
  });

  it.each([
    ["VERIFIED", true, "tv6.valid"],
    ["UNSIGNED", true, "tv6.valid"],
    ["INVALID", false, "tv6.broken"],
    ["UNAVAILABLE", false, "integrity.attestation.pending"],
  ] as const)(
    "shows %s for the anchor signature",
    async (attestation, chainOk, stateKey) => {
      server.use(
        http.get("*/api/v1/audit/verify", () =>
          ok({
            chains: [
              {
                source: "audit",
                ok: chainOk,
                sealed: 1,
                unsealed: 0,
                firstBroken: null,
                head: { seq: 1, hash: "hash-fixture-chain-head" },
                anchor: "MATCH",
                attestation,
              },
            ],
          }),
        ),
      );
      renderWithApp(<IntegrityPage />, {
        user: testUser({
          role: "AUDITOR",
          permissions: ["audit-entries:verify"],
        }),
      });

      expect(
        await screen.findByText(
          i18next.t(`audit:integrity.attestation.${attestation}`),
        ),
      ).toBeInTheDocument();
      expect(
        screen.getByText(i18next.t(`audit:${stateKey}`)),
      ).toBeInTheDocument();
      if (attestation === "UNAVAILABLE") {
        expect(
          screen.getByText(
            i18next.t("audit:tv6.workspace.brokenCount", { count: 0 }),
          ),
        ).toBeInTheDocument();
        expect(
          screen.queryByText(i18next.t("audit:integrity.broken")),
        ).not.toBeInTheDocument();
      }
    },
  );

  it("blocks users without verification permission", () => {
    renderWithApp(<IntegrityPage />);
    expect(screen.getByTestId("forbidden")).toBeInTheDocument();
    expect(screen.queryByTestId("integrity-rerun")).not.toBeInTheDocument();
  });
});

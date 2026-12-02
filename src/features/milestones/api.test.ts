import { describe, expect, it } from "vitest";
import {
  getContractTerms,
  getContractEvidence,
  decideException,
  importSignedContract,
  listExecutions,
  listTasks,
  proposeException,
  resolveDispute,
  type SignedContractPackage,
} from "./api";
import { http, ok, server } from "@/test/server";

describe("execution API", () => {
  it("sends pagination and search parameters supported by the service", async () => {
    const urls: URL[] = [];
    server.use(
      http.get("*/api/v1/executions", ({ request }) => {
        urls.push(new URL(request.url));
        return ok({ items: [], page: 2, limit: 5, total: 0 });
      }),
      http.get("*/api/v1/tasks", ({ request }) => {
        urls.push(new URL(request.url));
        return ok({ items: [], page: 3, limit: 10, total: 0 });
      }),
    );

    await Promise.all([listExecutions(2, "contract", 5), listTasks(3, 10)]);

    expect(urls[0].searchParams.get("page")).toBe("2");
    expect(urls[0].searchParams.get("limit")).toBe("5");
    expect(urls[0].searchParams.get("search")).toBe("contract");
    expect(urls[1].searchParams.get("page")).toBe("3");
    expect(urls[1].searchParams.get("limit")).toBe("10");
  });

  it("sends signed-package imports and dispute/exception actions to their endpoints", async () => {
    const calls: { path: string; body: unknown }[] = [];
    server.use(
      http.post("*/api/v1/*", async ({ request }) => {
        calls.push({
          path: new URL(request.url).pathname,
          body: await request.json(),
        });
        return ok({ id: "receipt-1" });
      }),
    );
    const signedPackage = {
      schema: "SCW_CONTRACT_PACKAGE_V1",
      contract: {
        id: "CT0103",
        code: "CT0103",
        title: "Network equipment",
        type: "GOODS",
        valueVnd: "10000000",
        start: "2026-01-01",
        end: "2026-12-31",
        approvalPolicy: "STANDARD",
      },
      parties: {
        buyer: { id: "B1", name: "Buyer" },
        supplier: { id: "S1", name: "Supplier" },
      },
      milestones: [
        {
          sequence: 1,
          type: "DELIVERY",
          due: "2026-02-01",
          percent: "100",
          plannedVnd: "10000000",
          requiredEvents: ["DELIVERY"],
          approvalRoles: ["CONTRACT_OWNER"],
        },
      ],
      members: [{ userId: "U1", side: "BUYER", duty: "APPROVER" }],
      document: {
        id: "DOC1",
        sha256: "a".repeat(64),
        sealedAt: "2026-01-01T00:00:00Z",
      },
      signatures: [
        {
          step: 1,
          signerId: "U1",
          signedAt: "2026-01-01T00:00:00Z",
          level: "DIGITAL",
        },
      ],
      ruleSet: { id: "RULE1", version: "1" },
    } satisfies SignedContractPackage;

    await Promise.all([
      importSignedContract(signedPackage),
      resolveDispute("DP/1", { option: "REQUEST_INFO", note: "Need details" }),
      proposeException("MS/1", { eventId: "EV1", reason: "Wrong submitter" }),
      decideException("EX/1", { approve: false, note: "Please correct" }),
    ]);

    expect(
      Object.fromEntries(calls.map(({ path, body }) => [path, body])),
    ).toEqual({
      "/api/v1/contract-imports": signedPackage,
      "/api/v1/disputes/DP%2F1/resolution": {
        option: "REQUEST_INFO",
        note: "Need details",
      },
      "/api/v1/milestones/MS%2F1/exceptions": {
        eventId: "EV1",
        reason: "Wrong submitter",
      },
      "/api/v1/exceptions/EX%2F1/decision": {
        approve: false,
        note: "Please correct",
      },
    });
  });

  it("reads authoring terms by the encoded contract ID", async () => {
    let path = "";
    server.use(
      http.get("*/api/v1/contracts/*", ({ request }) => {
        path = new URL(request.url).pathname;
        return ok({ id: "C/1", ruleSetId: "R_SERVICE_STD" });
      }),
    );
    expect((await getContractTerms("C/1")).ruleSetId).toBe("R_SERVICE_STD");
    expect(path).toBe("/api/v1/contracts/C%2F1");
  });
  it("reads real evidence in batches of at most eight without synthesizing actors or decisions", async () => {
    const { milestone } = await import("./test/fixtures");
    let active = 0;
    let peak = 0;
    server.use(
      http.get("*/api/v1/milestones/:id/evidence", async ({ params }) => {
        active++;
        peak = Math.max(peak, active);
        await new Promise((resolve) => setTimeout(resolve, 10));
        active--;
        return ok([
          {
            id: "ev-" + params.id,
            eventType: "DELIVERY",
            fileName: "Proof.pdf",
            sha256: "ab".repeat(32),
            submittedAt: "2026-12-01T00:00:00Z",
            verificationStatus: "UNVERIFIED",
          },
        ]);
      }),
    );
    const records = await getContractEvidence(
      Array.from({ length: 9 }, (_, index) => ({
        ...milestone,
        id: "m-" + index,
        sequence: index + 1,
      })),
    );
    expect(records).toHaveLength(9);
    expect(peak).toBe(8);
    expect(records[8]).toMatchObject({ milestoneId: "m-8", sequence: 9 });
    expect(records[8]).not.toHaveProperty("actor");
  });
});

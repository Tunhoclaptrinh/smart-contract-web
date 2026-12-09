import { beforeEach, describe, expect, it, vi } from "vitest";
import { platform } from "@/shared/api/platform";
import { http, ok, fail, server } from "@/test/server";
import "./test/mock-pdf";
import {
  getSigningConfig,
  getVerification,
  signSigningStep,
  saveSignatureSlots,
} from "./api";

const session = {
  id: "S1",
  contractId: "C1",
  organizationId: "B010",
  documentId: "D1",
  documentSha256: "a".repeat(64),
  status: "COMPLETED",
  digitalSignatureRequired: true,
  steps: [
    {
      stepNo: 1,
      signerUserId: "u-owner",
      signerName: "An",
      party: "BUYER",
      organizationId: "B010",
      status: "SIGNED",
      method: "USB_TOKEN",
      signedAt: "2026-12-03T00:00:00Z",
      proof: { keyFingerprint: "test-public-proof" },
    },
  ],
};
const evidence = {
  checkedAt: "2026-12-03T00:00:00Z",
  contentIntact: true,
  certificateStatus: "VALID",
  mode: "SIMULATED",
  revocationChecked: true,
  timestampVerified: true,
  invoiceLookup: null,
  signatures: [{ stepNo: 1, signerUserId: "u-owner", cryptoValid: true }],
};
beforeEach(() =>
  server.use(
    http.get("*/api/v1/signing-sessions/:id", () => ok(session)),
    http.get("*/api/v1/contracts/:id", () =>
      ok({ id: "C1", state: "SIGNING", code: "C1", valueVnd: "1000000" }),
    ),
    http.post("*/api/v1/verifications", () =>
      ok({ id: "V1" }, { status: 202 }),
    ),
  ),
);

describe("integration with authoritative signing APIs", () => {
  it("opens an existing signer session without requesting the restricted people directory", async () => {
    const forbidden = vi.fn();
    let directoryReads = 0;
    window.addEventListener("scw:forbidden", forbidden);
    server.use(
      http.get("*/api/v1/documents/:id", () =>
        ok({ id: "D1", name: "contract.pdf", frozen: true }),
      ),
      http.get("*/api/v1/directory/people", () => {
        directoryReads++;
        return fail(403, "PERMISSION_DENIED");
      }),
    );
    try {
      const result = await getSigningConfig("C1", undefined, false);
      expect(result.steps[0].signerName).toBe("An");
      expect(directoryReads).toBe(0);
      expect(forbidden).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener("scw:forbidden", forbidden);
    }
  });
  it("shows the recorded signer name and hides an ID when no name is available", async () => {
    server.use(
      http.get("*/api/v1/signing-sessions/:id", () =>
        ok({
          ...session,
          steps: [
            session.steps[0],
            {
              ...session.steps[0],
              stepNo: 2,
              signerUserId: "u-supplier",
              signerName: "u-supplier",
            },
          ],
        }),
      ),
      http.get("*/api/v1/verifications/:id", () =>
        ok({ id: "V1", status: "VERIFYING" }),
      ),
    );
    const result = await getVerification("C1");
    expect(result.signatures.map((signature) => signature.signerName)).toEqual([
      "An",
      "Chưa có họ tên người ký",
    ]);
  });
  it("does not mark a stored proof valid while backend verification is still pending", async () => {
    server.use(
      http.get("*/api/v1/verifications/:id", () =>
        ok({ id: "V1", status: "VERIFYING" }),
      ),
    );
    const result = await getVerification("C1");
    expect(result.signatures[0].status).toBe("UNVERIFIED");
    expect(result.verificationId).toBe("V1");
    expect(result.signatures[0].certExpiryYear).toBe(0);
  });
  it("polls the same verification job instead of creating another job", async () => {
    let posted = 0;
    server.use(
      http.post("*/api/v1/verifications", () => {
        posted++;
        return ok({ id: "V1" });
      }),
      http.get("*/api/v1/verifications/:id", () =>
        ok({ id: "V1", status: "VERIFIED", evidence }),
      ),
    );
    const first = await getVerification("C1");
    const second = await getVerification("C1", first.verificationId);
    expect(posted).toBe(1);
    expect(second.signatures[0].status).toBe("VALID");
    expect(second.effectiveAt).toBeNull();
  });
  it("rejects revoked certificates even when cryptographic evidence is valid", async () => {
    server.use(
      http.get("*/api/v1/verifications/:id", () =>
        ok({
          id: "V1",
          status: "VERIFIED",
          evidence: { ...evidence, certificateStatus: "REVOKED" },
        }),
      ),
    );
    expect((await getVerification("C1")).signatures[0].status).toBe("INVALID");
  });
  it("separates verified simulated signatures from unchecked certificate trust", async () => {
    server.use(
      http.get("*/api/v1/verifications/:id", () =>
        ok({
          id: "V1",
          status: "VERIFIED",
          evidence: { ...evidence, certificateStatus: "NOT_CHECKED" },
        }),
      ),
    );
    const result = await getVerification("C1");
    expect(result.signatures[0].status).toBe("VALID");
    expect(result.signatures[0].certificateTrusted).toBe(false);
    expect(result.certificateStatus).toBe("NOT_CHECKED");
  });
  it("surfaces verification failures without treating proofs as verified", async () => {
    server.use(
      http.post("*/api/v1/verifications", () =>
        fail(503, "PROVIDER_UNAVAILABLE"),
      ),
    );
    const result = await getVerification("C1");
    expect(result.verificationError).toBeTruthy();
    expect(result.signatures[0].status).toBe("UNVERIFIED");
  });
  it("starts a fresh verification when the document hash differs from the cached job", async () => {
    let created = 0;
    server.use(
      http.post("*/api/v1/verifications", () => {
        created++;
        return ok({ id: "V2" });
      }),
      http.get("*/api/v1/verifications/:id", () =>
        ok({
          id: "V2",
          documentId: "D1",
          signingSessionId: "S1",
          status: "VERIFIED",
          evidence,
        }),
      ),
    );
    const result = await getVerification("C1", "old-job", "b".repeat(64));
    expect(created).toBe(1);
    expect(result.verificationId).toBe("V2");
    expect(result.documentSha256).toBe(session.documentSha256);
  });
  it("does not turn a forbidden contract response into missing-contract fallback", async () => {
    server.use(
      http.get("*/api/v1/contracts/:id", () => fail(403, "FORBIDDEN")),
    );
    await expect(
      getSigningConfig("C1", undefined, false),
    ).rejects.toMatchObject({ status: 403 });
  });
  it("keeps the same document when refreshing unsaved placements and reads actual PDF page geometry", async () => {
    let generated = 0;
    server.use(
      http.get("*/api/v1/signing-sessions/:id", () =>
        fail(404, "SIGNING_NOT_FOUND"),
      ),
      http.get("*/api/v1/signing-sessions/contracts/:id/setup", () =>
        ok({
          status: "AGREED",
          signers: [
            {
              stepNo: 1,
              signerUserId: "u-owner",
              signerName: "An",
              party: "BUYER",
              organizationId: "B010",
            },
          ],
        }),
      ),
      http.post("*/api/v1/signing-sessions/contracts/:id/document", () => {
        generated++;
        return ok({ id: "D1" });
      }),
      http.get("*/api/v1/documents/:id", () =>
        ok({
          id: "D1",
          sha256: "a".repeat(64),
          signaturePositions: [],
          frozen: false,
          sealed: false,
        }),
      ),
    );
    const first = await getSigningConfig("C1");
    const next = await getSigningConfig("C1", first.documentId);
    expect(generated).toBe(1);
    expect(next.pageCount).toBe(2);
    expect(next.previewPages[0].height).toBeCloseTo((841.89 * 520) / 595.28);
    expect(next.previewPages[0].contentCheck).toBe("MANUAL");
    let positions: unknown;
    server.use(
      http.put(
        "*/api/v1/documents/:id/signature-positions",
        async ({ request }) => {
          positions = await request.json();
          return ok({ id: "D1" });
        },
      ),
    );
    await saveSignatureSlots(
      "C1",
      {
        1: {
          page: 1,
          x: 52,
          y: 73.54,
          w: 104,
          h: 73.54,
          look: "NAME_AND_TIME",
        },
      },
      "D1",
    );
    expect(positions).toMatchObject({
      positions: [{ signerUserId: "u-owner", page: 1, x: 0.1, width: 0.2 }],
    });
  });
  it("signs the contract sample with the signers' names when nothing was uploaded", async () => {
    let generated = 0;
    let sampled: { signers?: { name: string }[] } | undefined;
    let uploaded: FormDataEntryValue | null = null;
    server.use(
      http.get("*/api/v1/signing-sessions/:id", () =>
        fail(404, "SIGNING_NOT_FOUND"),
      ),
      http.get("*/api/v1/contracts/:id", () =>
        ok({
          id: "C1",
          code: "C1",
          title: "Cung cấp máy chủ",
          state: "AGREED",
          organizationId: "B010",
          supplierId: "S015",
          valueVnd: "1000000000",
          signers: [
            { party: "BUYER", userId: "u-owner" },
            { party: "SUPPLIER", userId: "u-supplier" },
          ],
          milestones: [],
        }),
      ),
      http.get("*/api/v1/directory/people", ({ request }) =>
        ok({
          organization: { id: "x", name: "x", kind: "BUYER" },
          total: 1,
          items: new URL(request.url).searchParams.get("organizationId")
            ? [
                {
                  userId: "u-supplier",
                  name: "Vũ Thanh Hà",
                  email: "",
                  role: "SUPPLIER",
                  title: "",
                },
              ]
            : [
                {
                  userId: "u-owner",
                  name: "Nguyễn Văn An",
                  email: "",
                  role: "CONTRACT_OWNER",
                  title: "",
                },
              ],
        }),
      ),
      http.get("*/api/v1/signing-sessions/contracts/:id/setup", () =>
        ok({
          status: "AGREED",
          signers: [
            {
              stepNo: 1,
              signerUserId: "u-owner",
              signerName: "u-owner",
              party: "BUYER",
              organizationId: "B010",
            },
            {
              stepNo: 2,
              signerUserId: "u-supplier",
              signerName: "u-supplier",
              party: "SUPPLIER",
              organizationId: "S015",
            },
          ],
        }),
      ),
      http.post("*/api/v1/contracts/samples", async ({ request }) => {
        sampled = (await request.json()) as typeof sampled;
        return new Response("%PDF-1.3", {
          headers: { "Content-Type": "application/pdf" },
        });
      }),
      http.post("*/api/v1/signing-sessions/contracts/:id/document", () => {
        generated++;
        return ok({ id: "D1" });
      }),
      http.get("*/api/v1/documents/:id", () =>
        ok({ id: "D2", sha256: "b".repeat(64), frozen: false }),
      ),
    );
    // jsdom's FormData does not reach the mock server through fetch, so the upload is recorded.
    const request = platform.request.bind(platform);
    const upload = vi
      .spyOn(platform, "request")
      .mockImplementation((path, init) => {
        if (path !== "/documents" || !(init?.body instanceof FormData))
          return request(path, init);
        uploaded = init.body.get("purpose");
        return Promise.resolve({ id: "D2" } as never);
      });
    const config = await getSigningConfig("C1", undefined, true, true);
    upload.mockRestore();
    expect(generated).toBe(0);
    expect(uploaded).toBe("PRIMARY");
    expect(config.documentId).toBe("D2");
    expect(sampled?.signers?.map((signer) => signer.name)).toEqual([
      "Nguyễn Văn An",
      "Vũ Thanh Hà",
    ]);
    expect(config.steps.map((step) => step.signerName)).toEqual([
      "Nguyễn Văn An",
      "Vũ Thanh Hà",
    ]);
  });
  it("forwards a stable operation key when retrying the same signing request", async () => {
    const keys: (string | null)[] = [];
    server.use(
      http.post(
        "*/api/v1/signing-sessions/:id/steps/:step/sign",
        ({ request }) => {
          keys.push(request.headers.get("Idempotency-Key"));
          return ok({ status: "SIGNED", session });
        },
      ),
    );
    const input = {
      sessionId: "S1",
      stepNo: 1,
      method: "USB_TOKEN" as const,
      operationKey: "same-operation",
    };
    await signSigningStep(input);
    await signSigningStep(input);
    expect(keys).toEqual(["same-operation", "same-operation"]);
  });
});

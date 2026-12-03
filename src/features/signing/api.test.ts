import { afterEach, expect, it } from "vitest";
import { HttpResponse } from "msw";
import { server, http, ok, fail } from "@/test/server";
import { ACCESS_TOKEN_KEY } from "@/shared/api/platform";
import {
  approveSigningDevice,
  createSigningSession,
  downloadSigningDocument,
  getDeviceChallenge,
  getSigningSetup,
  newSigningOperationKey,
  saveSignaturePositions,
  signStep,
  startSignatureVerification,
  verifyPublicHash,
} from "./api";

afterEach(() => localStorage.removeItem(ACCESS_TOKEN_KEY));

it("loads the authoritative setup and encodes the contract identifier", async () => {
  server.use(
    http.get("*/api/v1/signing-sessions/contracts/:id/setup", ({ params }) => {
      expect(params.id).toBe("C/01");
      return ok({
        title: "Contract",
        status: "AGREED",
        documentId: null,
        signers: [],
      });
    }),
  );
  expect((await getSigningSetup("C/01")).status).toBe("AGREED");
});

it("leaves signer order and signature policy to the contract service", async () => {
  server.use(
    http.post("*/api/v1/signing-sessions", async ({ request }) => {
      expect(await request.json()).toEqual({
        contractId: "C1",
        documentId: "D1",
      });
      return ok({ id: "S1" }, { status: 201 });
    }),
  );
  expect((await createSigningSession("C1", "D1")).id).toBe("S1");
});

it("sends normalized PDF positions without modifying their coordinates", async () => {
  const positions = [
    { signerUserId: "u1", page: 2, x: 0.1, y: 0.3, width: 0.2, height: 0.1 },
  ];
  server.use(
    http.put(
      "*/api/v1/documents/D1/signature-positions",
      async ({ request }) => {
        expect(await request.json()).toEqual({ positions });
        return ok({ id: "D1", signaturePositions: positions });
      },
    ),
  );
  expect(
    (await saveSignaturePositions("D1", positions)).signaturePositions,
  ).toEqual(positions);
});

it("preserves the operation key and document hash for signing retries", async () => {
  const keys: (string | null)[] = [];
  const operationKey = newSigningOperationKey();
  const input = {
    method: "USB_TOKEN" as const,
    documentSha256: "a".repeat(64),
  };
  server.use(
    http.post(
      "*/api/v1/signing-sessions/S1/steps/1/sign",
      async ({ request }) => {
        keys.push(request.headers.get("Idempotency-Key"));
        expect(await request.json()).toEqual(input);
        return ok({ status: "SIGNED" });
      },
    ),
  );
  await signStep("S1", 1, input, operationKey);
  await signStep("S1", 1, input, operationKey);
  expect(keys).toEqual([operationKey, operationKey]);
});

it("exposes NOT_YOUR_TURN rather than inventing a signed state", async () => {
  server.use(
    http.post("*/api/v1/signing-sessions/S1/steps/2/sign", () =>
      fail(409, "NOT_YOUR_TURN"),
    ),
  );
  await expect(
    signStep(
      "S1",
      2,
      { method: "USB_TOKEN", documentSha256: "a".repeat(64) },
      "operation-2",
    ),
  ).rejects.toMatchObject({ status: 409, code: "NOT_YOUR_TURN" });
});

it("downloads PDF bytes with the caller's bearer header", async () => {
  localStorage.setItem(ACCESS_TOKEN_KEY, "test-token");
  server.use(
    http.get("*/api/v1/documents/D1/content", ({ request }) => {
      expect(request.headers.get("Authorization")).toBe("Bearer test-token");
      return new HttpResponse("%PDF-1.7", {
        headers: { "Content-Type": "application/pdf" },
      });
    }),
  );
  const blob = await downloadSigningDocument("D1");
  expect(blob.type).toBe("application/pdf");
  expect(blob.size).toBe(8);
});

it("reads the device challenge belonging to a specific session and step", async () => {
  server.use(
    http.get("*/api/v1/signing-sessions/S1/steps/2/challenge", () =>
      ok({ status: "PENDING", code: "1234" }),
    ),
  );
  expect((await getDeviceChallenge("S1", 2)).code).toBe("1234");
});

it("submits only the four-digit device code", async () => {
  server.use(
    http.post(
      "*/api/v1/signing-sessions/S1/steps/2/challenge",
      async ({ request }) => {
        expect(await request.json()).toEqual({ code: "1234" });
        return ok({ status: "APPROVED" });
      },
    ),
  );
  expect((await approveSigningDevice("S1", 2, "1234")).status).toBe("APPROVED");
});

it("preserves an invalid device code error for the form", async () => {
  server.use(
    http.post("*/api/v1/signing-sessions/S1/steps/2/challenge", () =>
      fail(422, "DEVICE_CODE_INVALID"),
    ),
  );
  await expect(approveSigningDevice("S1", 2, "0000")).rejects.toMatchObject({
    code: "DEVICE_CODE_INVALID",
  });
});

it("starts asynchronous signature verification without declaring it valid", async () => {
  server.use(
    http.post("*/api/v1/verifications", async ({ request }) => {
      expect(await request.json()).toEqual({
        signingSessionId: "S1",
        kind: "SIGNATURE",
      });
      return ok({ id: "V1", status: "VERIFYING" }, { status: 202 });
    }),
  );
  expect((await startSignatureVerification("S1")).status).toBe("VERIFYING");
});

it("retains SIMULATED assurance on public verification", async () => {
  server.use(
    http.get("*/api/v1/public/verify", ({ request }) => {
      expect(new URL(request.url).searchParams.get("hash")).toBe(
        "a".repeat(64),
      );
      return ok({ status: "VALID", level: "SIMULATED" });
    }),
  );
  expect(await verifyPublicHash("a".repeat(64))).toMatchObject({
    status: "VALID",
    level: "SIMULATED",
  });
});

it("propagates invalid hash validation", async () => {
  server.use(
    http.get("*/api/v1/public/verify", () => fail(400, "INVALID_HASH")),
  );
  await expect(verifyPublicHash("bad")).rejects.toMatchObject({
    status: 400,
    code: "INVALID_HASH",
  });
});

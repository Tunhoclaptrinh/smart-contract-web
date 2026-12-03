import { describe, expect, it } from "vitest";
import { signerDisplayName } from "./signer-display-name";

const user = { id: "u-owner", displayName: "Chu Văn An" };
const unavailable = "Chưa có họ tên người ký";

describe("signer display names", () => {
  it("uses the authenticated user's name instead of their technical ID", () => {
    const step = { signerUserId: "u-owner", signerName: "u-owner" };
    expect(signerDisplayName(step, user, unavailable)).toBe("Chu Văn An");
    expect(step.signerUserId).toBe("u-owner");
  });
  it("preserves a different signer's actual name", () => {
    expect(
      signerDisplayName(
        { signerUserId: "u-supplier", signerName: "Trần Minh Hà" },
        user,
        unavailable,
      ),
    ).toBe("Trần Minh Hà");
  });
  it("does not pretend another user's ID is a personal name", () => {
    expect(
      signerDisplayName(
        { signerUserId: "u-supplier", signerName: "u-supplier" },
        user,
        unavailable,
      ),
    ).toBe(unavailable);
  });
});

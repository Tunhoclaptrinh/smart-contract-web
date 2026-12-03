import { describe, expect, it } from "vitest";
import { fileKindOf, fillDocumentBody } from "./uploadDraft";

describe("contract files (CodeCash uploadDraft)", () => {
  it("takes PDF and DOCX only, by extension", () => {
    expect(fileKindOf("hop-dong.PDF")).toBe("PDF");
    expect(fileKindOf("phu-luc.docx")).toBe("DOCX");
    expect(fileKindOf("bang.xlsx")).toBeNull();
    expect(fileKindOf("khong-duoi")).toBeNull();
  });

  it("fills the variables of the contract's own text; an unknown one stays as typed", () => {
    expect(
      fillDocumentBody(
        "{{ buyer }} giao cho {{supplier}} trước {{endDate}}, {{x}}",
        {
          buyer: "Nova An",
          supplier: "Phú Minh",
          endDate: undefined,
        },
      ),
    ).toBe("Nova An giao cho Phú Minh trước {{endDate}}, {{x}}");
  });
});

import { expect, it } from "vitest";
import { demoContractTitle } from "./demo-contract-title";

const legacy = "Newman TV3 3c31b685-154c-49d8-9a48-1686f4e90fdb";
it("gives legacy test records readable and stable labels", () => {
  expect(demoContractTitle(legacy, "B010-2026-0001")).toBe(
    "Hợp đồng cung cấp thiết bị văn phòng",
  );
  expect(demoContractTitle(legacy, "B010-2026-0002")).toBe(
    "Hợp đồng cung cấp máy tính và phụ kiện",
  );
});
it("preserves titles entered by users", () => {
  expect(demoContractTitle("Hợp đồng bảo trì máy chủ", "B010-2026-0001")).toBe(
    "Hợp đồng bảo trì máy chủ",
  );
  expect(
    demoContractTitle("Newman TV3 theo yêu cầu khách hàng", "B010-2026-0001"),
  ).toBe("Newman TV3 theo yêu cầu khách hàng");
});
it("preserves titles when the contract identifier is unknown", () => {
  expect(demoContractTitle(legacy, "unknown")).toBe(legacy);
});

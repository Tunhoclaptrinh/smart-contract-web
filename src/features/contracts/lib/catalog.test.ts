import { describe, expect, it } from "vitest";
import { describes, pickStages, type DraftStage } from "./catalog";

const defaults = [
  {
    type: "SIGNING",
    name: "Signing",
    eventTypes: ["CONTRACT_SIGNED"],
    latePenalty: false,
    offsetDays: 5,
  },
  {
    type: "DELIVERY",
    name: "Delivery",
    eventTypes: ["DELIVERY", "INVOICE"],
    latePenalty: true,
    offsetDays: 30,
  },
  {
    type: "ACCEPTANCE",
    name: "Acceptance",
    eventTypes: ["ACCEPTANCE"],
    latePenalty: true,
    offsetDays: 45,
  },
];
const stage = (type: string, paymentPercent: string): DraftStage => ({
  type,
  name: type,
  paymentPercent,
  eventTypes: [],
  latePenalty: true,
  offsetDays: 0,
});

describe("pickStages", () => {
  it("starts a ticked milestone from the rule set's suggestion, in contract order", () => {
    const stages = pickStages(
      [],
      ["ACCEPTANCE", "SIGNING"],
      defaults,
      (type) => (type === "SIGNING" ? "Ký hợp đồng" : type),
    );
    expect(stages.map((s) => s.type)).toEqual(["SIGNING", "ACCEPTANCE"]);
    expect(stages[0]).toMatchObject({
      name: "Ký hợp đồng",
      paymentPercent: "",
      eventTypes: ["CONTRACT_SIGNED"],
      latePenalty: false,
      offsetDays: 5,
    });
  });

  it("keeps what was typed for a stage still ticked and drops the unticked", () => {
    const stages = pickStages(
      [stage("SIGNING", "20"), stage("DELIVERY", "80"), stage("CUSTOM", "0")],
      ["SIGNING", "ACCEPTANCE"],
      defaults,
    );
    expect(stages.map((s) => [s.type, s.paymentPercent])).toEqual([
      ["SIGNING", "20"],
      ["ACCEPTANCE", ""],
      ["CUSTOM", "0"],
    ]);
  });
});

describe("describes", () => {
  it("asks a description for a sentence, as the service does", () => {
    expect(describes("d")).toBe(false);
    expect(describes("Giao hàng hoá")).toBe(false);
    expect(describes("Nhà cung cấp giao hàng cho bên mua")).toBe(true);
    expect(describes("   ")).toBe(false);
  });
});

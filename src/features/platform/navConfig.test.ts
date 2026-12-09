import { expect, it } from "vitest";
import en from "@/locales/en/platform.json";
import vi from "@/locales/vi/platform.json";
import { navFor } from "@/shared/layout/navConfig";

const platformLabel = (role: Parameters<typeof navFor>[0]) =>
  navFor(role, ["organizations:read", "users:read"])
    .flatMap((section) => section.items)
    .find((item) => item.key === "platform")?.labelKey;

it("names the administration area for the system only for the platform operator", () => {
  expect(platformLabel("SYSTEM_ADMIN")).toBe("title");
  expect(platformLabel("ORG_ADMIN")).toBe("titleCompany");
  expect(platformLabel("CONTRACT_OWNER")).toBe("titleCompany");
});

it("has a translation for both names of the administration area", () => {
  for (const locale of [vi, en]) {
    expect(typeof locale.title).toBe("string");
    expect(typeof locale.titleCompany).toBe("string");
  }
});

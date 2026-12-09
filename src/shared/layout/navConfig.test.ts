import { expect, it } from "vitest";
import { navFor } from "./navConfig";

const platformLabel = (role: Parameters<typeof navFor>[0]) =>
  navFor(role, ["organizations:read", "users:read"])
    .flatMap((section) => section.items)
    .find((item) => item.key === "platform")?.labelKey;

it("names the administration area for the system only for the platform operator", () => {
  expect(platformLabel("SYSTEM_ADMIN")).toBe("title");
  expect(platformLabel("ORG_ADMIN")).toBe("titleCompany");
  expect(platformLabel("CONTRACT_OWNER")).toBe("titleCompany");
});

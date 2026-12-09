import { ACCESS_TOKEN_KEY } from "@/shared/api/platform";

async function start() {
  if (
    location.pathname === "/audit/overview" &&
    !location.search &&
    matchMedia("(max-width: 991px)").matches &&
    localStorage.getItem(ACCESS_TOKEN_KEY)
  ) {
    const opened = await import("@/features/audit/overview-entry")
      .then(({ openAuditOverview }) => openAuditOverview())
      .catch(() => false);
    if (opened) return;
  }
  await import("./bootstrap");
}

void start();

import { readFile } from "node:fs/promises";
const config = JSON.parse(
  await readFile(new URL("../vercel.json", import.meta.url), "utf8"),
);
const route = config.rewrites?.find((row) => row.source === "/api/:path*");
if (
  !route ||
  !route.destination.startsWith("https://") ||
  new URL(route.destination).hostname.endsWith(".invalid")
)
  throw new Error(
    "Configure your Render gateway first: node scripts/configure-vercel.mjs https://YOUR-GATEWAY.onrender.com",
  );

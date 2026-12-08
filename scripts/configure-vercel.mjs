// Public routing configuration only. No API keys or database credentials belong in Vercel's client bundle.
import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
export function vercelConfig(gateway) {
  const origin = new URL(gateway);
  if (
    origin.protocol !== "https:" ||
    origin.username ||
    origin.password ||
    origin.search ||
    origin.hash ||
    (origin.pathname !== "/" && origin.pathname !== "") ||
    origin.hostname.endsWith(".invalid")
  )
    throw new Error(
      "Use the HTTPS gateway origin only, without a path, credentials or query string",
    );
  return {
    $schema: "https://openapi.vercel.sh/vercel.json",
    framework: "vite",
    installCommand: "corepack enable && pnpm install --frozen-lockfile",
    buildCommand: "node scripts/assert-vercel-config.mjs && pnpm build",
    outputDirectory: "dist",
    headers: [
      {
        source: "/api/:path*",
        headers: [{ key: "Cache-Control", value: "no-store" }],
      },
    ],
    rewrites: [
      { source: "/api/:path*", destination: `${origin.origin}/api/:path*` },
      { source: "/((?!api/).*)", destination: "/index.html" },
    ],
  };
}
export async function configure(gateway, file = "vercel.json") {
  await writeFile(file, JSON.stringify(vercelConfig(gateway), null, 2) + "\n");
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  if (!process.argv[2])
    throw new Error(
      "Usage: node scripts/configure-vercel.mjs https://YOUR-GATEWAY.onrender.com",
    );
  await configure(process.argv[2]);
  console.log(
    "vercel.json updated. Commit/push this public config, then import the web repo into Vercel (Hobby). No frontend secrets are required.",
  );
}

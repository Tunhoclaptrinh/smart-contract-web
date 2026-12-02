// Run the standard screenshot tool against the read-only reference app's auth storage keys.
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";
const tool = process.env.REFERENCE_SCREENSHOT_SCRIPT || resolve("scripts/screenshots.mjs");
const source = (await readFile(tool, "utf8"))
  .replaceAll("scw.onboarding", "codecash.onboarding")
  .replaceAll("scw.accessToken", "codecash.accessToken");
const result = spawnSync(process.execPath, ["--input-type=module", "-", ...process.argv.slice(2)], {
  input: source,
  stdio: ["pipe", "inherit", "inherit"],
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;

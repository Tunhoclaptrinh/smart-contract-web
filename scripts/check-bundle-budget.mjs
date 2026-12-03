import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const ASSETS_DIR = "dist/assets";

/** Maximum gzipped size budgets in kB for production chunks built by Vite. */
const BUDGETS_KB = [
  {
    name: "app entry JS (index-*.js)",
    pattern: /^index-.*\.js$/,
    maxGzipKb: 95,
  },
  {
    name: "app entry CSS (index-*.css)",
    pattern: /^index-.*\.css$/,
    maxGzipKb: 15,
  },
  {
    name: "workspace UI (scw-ui-*.js)",
    pattern: /^scw-ui-.*\.js$/,
    maxGzipKb: 70,
  },
  {
    name: "workspace contracts (scw-contracts-*.js)",
    pattern: /^scw-contracts-.*\.js$/,
    maxGzipKb: 25,
  },
  { name: "vendor-react", pattern: /^vendor-react-.*\.js$/, maxGzipKb: 115 },
  { name: "vendor-antd", pattern: /^vendor-antd-.*\.js$/, maxGzipKb: 385 },
  { name: "vendor-icons", pattern: /^vendor-icons-.*\.js$/, maxGzipKb: 35 },
  {
    name: "vendor-tanstack",
    pattern: /^vendor-tanstack-.*\.js$/,
    maxGzipKb: 25,
  },
  { name: "vendor-state", pattern: /^vendor-state-.*\.js$/, maxGzipKb: 20 },
  { name: "vendor-i18n", pattern: /^vendor-i18n-.*\.js$/, maxGzipKb: 30 },
  { name: "vendor (misc)", pattern: /^vendor-[^-]+\.js$/, maxGzipKb: 25 },
];

const files = readdirSync(ASSETS_DIR)
  .filter((name) => name.endsWith(".js") || name.endsWith(".css"))
  .sort();

const rows = files.map((file) => {
  const fullPath = join(ASSETS_DIR, file);
  const rawBytes = statSync(fullPath).size;
  const gzipBytes = gzipSync(readFileSync(fullPath)).length;
  return {
    file,
    rawKb: Number((rawBytes / 1024).toFixed(2)),
    gzipKb: Number((gzipBytes / 1024).toFixed(2)),
  };
});

const failures = [];
for (const budget of BUDGETS_KB) {
  const matched = rows.filter((r) => budget.pattern.test(r.file));
  for (const item of matched) {
    if (item.gzipKb > budget.maxGzipKb) {
      failures.push(
        `${budget.name} (${item.file}): ${item.gzipKb} kB gzip exceeds budget ${budget.maxGzipKb} kB`,
      );
    }
  }
}

console.log(`Bundle budget report (${rows.length} JS/CSS chunks):`);
for (const row of rows
  .slice()
  .sort((a, b) => b.gzipKb - a.gzipKb)
  .slice(0, 12)) {
  console.log(
    `  ${row.file.padEnd(42)} ${String(row.rawKb).padStart(8)} kB raw | ${String(row.gzipKb).padStart(7)} kB gzip`,
  );
}

if (failures.length > 0) {
  console.error("\nBundle budget exceeded:");
  for (const msg of failures) console.error(" - " + msg);
  process.exit(1);
}

console.log("\nAll bundle size budgets passed.");

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm, rmdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const web = new URL(process.env.WEB_URL || "http://127.0.0.1:4178");
assert.ok(
  ["127.0.0.1", "localhost"].includes(web.hostname) &&
    ["http:", "https:"].includes(web.protocol),
  "Use a local web instance backed by the demo gateway.",
);
const output = resolve(process.argv[2] ?? "docs/kich-ban/anh");
const email = "auditor@scw.vn";
const source = "contract";

async function api(path, options) {
  const response = await fetch(new URL(`/api/v1${path}`, web), {
    ...options,
    signal: AbortSignal.timeout(15_000),
  });
  assert.ok(response.ok, `${path} returned HTTP ${response.status}`);
  return (await response.json()).data;
}

const { accessToken } = await api("/auth/demo-login", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ email }),
});
const { items } = await api(`/audit-entries?source=${source}&page=1&limit=10`, {
  headers: { authorization: `Bearer ${accessToken}` },
});
const bySequence = new Map(items.map((entry) => [entry.seq, entry]));
const sha256 = /^[a-f0-9]{64}$/i;
const next = items.find(
  (entry) =>
    sha256.test(entry.prevHash ?? "") &&
    sha256.test(bySequence.get(entry.seq - 1)?.hash ?? ""),
);
assert.ok(next, "The demo needs two consecutive, sealed Contract entries.");
const previous = bySequence.get(next.seq - 1);
const changedHash = `${next.prevHash[0] === "0" ? "1" : "0"}${next.prevHash.slice(1)}`;
const details = `css=[data-testid=${JSON.stringify(`audit-entry-${previous.id}`)}]`;
const input = "css=[role=dialog] input";
const compare = { click: "text=So sánh mã băm" };
const openComparison = { click: "label=Đối chiếu mã băm bản ghi" };

const scenario = {
  name: "tv6-lien-ket-ma-bam",
  login: email,
  lang: "vi",
  viewports: ["1280x800", "390x844"],
  steps: [
    { goto: "/audit/entries" },
    { click: "label=Dịch vụ nguồn" },
    { click: `css=.ant-select-item-option[title="${source}"]` },
    { click: details },
    openComparison,
    { type: { into: input, text: next.prevHash } },
    compare,
    { expectText: "Hai mã băm khớp nhau" },
    { screenshot: "ma-bam-truoc-khop" },
    { press: "Escape" },
    openComparison,
    { type: { into: input, text: changedHash } },
    compare,
    { expectText: "Hai mã băm khác nhau" },
    { screenshot: "doi-mot-ky-tu" },
  ],
};

const directory = await mkdtemp(join(tmpdir(), "scw-hash-proof-"));
const file = join(directory, "scenario.json");
try {
  await writeFile(file, JSON.stringify(scenario));
  console.log(`${source} #${next.seq} → #${previous.seq}`);
  const runner = fileURLToPath(
    new URL("../../../../scripts/screenshots.mjs", import.meta.url),
  );
  const child = spawn(
    process.execPath,
    [runner, "--url", web.origin, "--scenario", file, "--out", output],
    { stdio: "inherit", windowsHide: true },
  );
  const [code] = await once(child, "exit");
  process.exitCode = code ?? 1;
} finally {
  await rm(file, { force: true });
  await rmdir(directory);
}

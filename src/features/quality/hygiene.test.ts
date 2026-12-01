import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "../../..");

function collectKeys(obj: Record<string, unknown>, prefix = ""): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const next = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      keys.push(...collectKeys(v as Record<string, unknown>, next));
    } else {
      keys.push(next);
    }
  }
  return keys.sort();
}

const CONVENTIONAL_RE =
  /^(?:feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)(?:\s*,\s*(?:feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert))*(?:\([a-z0-9_.,/-]+\))?!?: .+/;

describe("repository quality gates (LT-09 & i18n parity)", () => {
  it("ignores local secret and build files in .gitignore and documents dev proxy in .env.example", () => {
    const gitignore = readFileSync(resolve(ROOT, ".gitignore"), "utf8");
    expect(gitignore).toContain(".env");
    expect(gitignore).toContain(".env.*");
    expect(gitignore).toContain("!.env.example");
    expect(gitignore).toContain("coverage/");
    expect(gitignore).toContain("dist/");

    const envExample = readFileSync(resolve(ROOT, ".env.example"), "utf8");
    expect(envExample).toContain("VITE_API_PROXY=");
    expect(envExample).not.toMatch(/SECRET\s*=\s*\S+/);
  });

  it("keeps identical translation key sets between vi and en across every namespace", () => {
    const viDir = resolve(ROOT, "src/locales/vi");
    const enDir = resolve(ROOT, "src/locales/en");
    const viFiles = readdirSync(viDir).sort();
    const enFiles = readdirSync(enDir).sort();
    expect(viFiles).toEqual(enFiles);

    for (const file of viFiles) {
      const viJson = JSON.parse(readFileSync(resolve(viDir, file), "utf8"));
      const enJson = JSON.parse(readFileSync(resolve(enDir, file), "utf8"));
      expect(collectKeys(viJson)).toEqual(collectKeys(enJson));
    }
  });

  it("enforces Conventional Commits across recent non-merge commits", () => {
    if (!existsSync(resolve(ROOT, ".git"))) return;
    const raw = execFileSync(
      "git",
      ["log", "--no-merges", "-n", "25", "--format=%s"],
      { cwd: ROOT, encoding: "utf8" },
    ).trim();
    const subjects = raw ? raw.split("\n").filter(Boolean) : [];
    const invalid = subjects.filter((s) => !CONVENTIONAL_RE.test(s));
    expect(invalid).toEqual([]);
  });
});

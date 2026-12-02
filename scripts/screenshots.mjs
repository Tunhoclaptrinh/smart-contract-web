/**
 * Screenshots and click-through scenarios against a running web app and backend.
 *
 *   pnpm screenshots                                  every route of docs/kich-ban/routes.json
 *   pnpm screenshots --scenario docs/kich-ban/x.json  run one scenario (steps, checks, shots)
 *   pnpm screenshots --scenario all                   every docs/kich-ban/*.scenario.json
 *
 * Options: --url <web> (default http://127.0.0.1:5173; `pnpm dev` with the compose stack up),
 *          --viewport 1280x800,390x844 (default both), --lang vi|en (default vi),
 *          --login <email> (default owner@novaan.vn; the demo password is not needed),
 *          --out <dir> (default docs/kich-ban/anh).
 *
 * A scenario is JSON: { name, login?, lang?, viewports?, steps: [...] }. Each step is one of
 *   { goto: "/contracts" }                      open a path
 *   { click: "text=Draft a contract" }          click an element (selectors below)
 *   { type: { into: "placeholder=Search", text: "B010" } }
 *   { press: "Enter" }
 *   { waitFor: "text=B010-2026" }               wait up to 8 s for an element
 *   { expectText: "Total" }                     fail unless the text is visible (8 s)
 *   { expectNoText: "Unable to display" }       fail if the text is visible after the wait
 *   { screenshot: "filtered" }                  save <out>/<scenario>-<viewport>-<n>-<name>.png
 *   { wait: 500 }                               pause in milliseconds
 * Selectors: "css=<selector>" (also the default), "text=<visible text>", "placeholder=<text>",
 * "label=<aria-label or label text>". A failed step stops the scenario, saves a FAIL screenshot
 * and makes the command exit 1, so a scenario is also a repeatable check.
 */
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as wait } from "node:timers/promises";

const args = (() => {
  const out = {};
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith("--")) continue;
    const next = argv[i + 1];
    out[argv[i].slice(2)] = next && !next.startsWith("--") ? argv[++i] : true;
  }
  return out;
})();

const ROOT = process.cwd();
const BASE = String(args.url ?? "http://127.0.0.1:5173").replace(/\/$/, "");
const OUT = resolve(ROOT, String(args.out ?? "docs/kich-ban/anh"));
const DEFAULT_VIEWPORTS = String(args.viewport ?? "1280x800,390x844").split(",");
const DEFAULT_LOGIN = String(args.login ?? "owner@novaan.vn");
const DEFAULT_LANG = String(args.lang ?? "vi");
const WAIT_MS = 8000;

const DEFAULT_ROUTES = [
  { name: "login", path: "/login", auth: false },
  { name: "home", path: "/home" },
  { name: "contracts", path: "/contracts" },
  { name: "contract-new", path: "/contracts/new" },
  { name: "executions", path: "/execution/contracts" },
  { name: "tasks", path: "/tasks" },
  { name: "audit", path: "/audit/overview" },
  { name: "account", path: "/account" },
];

function parseViewport(text) {
  const [w, h] = text.split("x").map(Number);
  if (!w || !h) throw new Error(`Bad viewport "${text}", use WIDTHxHEIGHT`);
  return { w, h, key: `${w}`, mobile: w < 700 };
}

async function demoLogin(email) {
  const res = await fetch(`${BASE}/api/v1/auth/demo-login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email }),
  }).catch(() => undefined);
  if (!res?.ok)
    throw new Error(
      `Demo login failed for ${email} at ${BASE} (is the web running with the compose stack up?)`,
    );
  const { data } = await res.json();
  return { token: data.accessToken ?? data.token, userId: data.user.id };
}

async function launchChrome() {
  const profile = await mkdtemp(join(tmpdir(), "scw-shots-"));
  const chrome = spawn(
    process.env.CHROME_BIN || "google-chrome",
    [
      "--headless",
      "--no-sandbox",
      "--no-first-run",
      "--remote-debugging-port=0",
      `--user-data-dir=${profile}`,
      "about:blank",
    ],
    { stdio: "ignore" },
  );
  let childError;
  chrome.once("error", (err) => (childError = err));
  let port = "";
  for (let i = 0; i < 100 && !port; i++) {
    if (childError) throw childError;
    port = (
      await readFile(join(profile, "DevToolsActivePort"), "utf8").catch(() => "")
    ).split("\n")[0];
    if (!port) await wait(150);
  }
  if (!port) throw new Error("Chrome DevTools port did not appear (set CHROME_BIN?)");
  const tabs = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json());
  const tab = tabs.find((t) => t.type === "page");
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((ok, fail) => {
    ws.addEventListener("open", ok, { once: true });
    ws.addEventListener("error", fail, { once: true });
  });
  let nextId = 0;
  const pageErrors = [];
  ws.addEventListener("message", (msg) => {
    const evt = JSON.parse(msg.data);
    if (evt.method === "Runtime.exceptionThrown")
      pageErrors.push(evt.params?.exceptionDetails?.exception?.description ?? "exception");
  });
  const cdp = (method, params = {}) =>
    new Promise((ok, fail) => {
      const id = ++nextId;
      const timer = setTimeout(() => {
        ws.removeEventListener("message", onMsg);
        fail(new Error(`CDP timeout: ${method}`));
      }, 15000);
      function onMsg(msg) {
        const reply = JSON.parse(msg.data);
        if (reply.id !== id) return;
        clearTimeout(timer);
        ws.removeEventListener("message", onMsg);
        if (reply.error) fail(new Error(reply.error.message));
        else ok(reply.result);
      }
      ws.addEventListener("message", onMsg);
      ws.send(JSON.stringify({ id, method, params }));
    });
  await cdp("Page.enable");
  await cdp("Runtime.enable");
  return {
    cdp,
    pageErrors,
    async close() {
      ws.close();
      chrome.kill();
      await wait(250);
      await rm(profile, { recursive: true, force: true }).catch(() => {});
    },
  };
}

// Page-side helpers, injected as a string so they run in the page.
const PAGE_HELPERS = `
  window.__shot = {
    visible(el) {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none";
    },
    find(selector) {
      const m = /^(css|text|placeholder|label)=([\\s\\S]*)$/.exec(selector);
      const kind = m ? m[1] : "css";
      const value = m ? m[2] : selector;
      let list;
      if (kind === "css") list = [...document.querySelectorAll(value)];
      else if (kind === "placeholder") list = [...document.querySelectorAll("[placeholder]")].filter((e) => e.getAttribute("placeholder").includes(value));
      else if (kind === "label") list = [...document.querySelectorAll("[aria-label], label")].filter((e) => (e.getAttribute("aria-label") || e.textContent || "").trim().includes(value));
      else {
        const all = [...document.querySelectorAll("button, a, [role='button'], [role='tab'], [role='menuitem'], li, span, div, p, h1, h2, h3, label, td, th")];
        list = all.filter((e) => e.children.length === 0 || e.matches("button, a, [role='button'], [role='tab'], [role='menuitem']"))
          .filter((e) => (e.innerText || e.textContent || "").trim().includes(value));
      }
      return list.find((e) => this.visible(e)) || null;
    },
    hasText(text) { return document.body.innerText.includes(text); },
    hitPoint(el) {
      const r = el.getBoundingClientRect();
      const left = Math.max(0, r.left), right = Math.min(innerWidth, r.right);
      const top = Math.max(0, r.top), bottom = Math.min(innerHeight, r.bottom);
      if (right <= left || bottom <= top) return null;
      const xs = [(left + right) / 2, left + 1, right - 1];
      const ys = [(top + bottom) / 2, top + 1, bottom - 1];
      for (const x of xs) for (const y of ys) {
        const hit = document.elementFromPoint(x, y);
        if (hit && (hit === el || el.contains(hit))) return { x: Math.round(x), y: Math.round(y) };
      }
      return null;
    },
    async center(selector) {
      const el = this.find(selector);
      if (!el) return null;
      // Native scrolling inside a clipped tab strip can be reset by its scroll handler.
      // Keep a target already under the pointer in place; after scrolling, let layout settle.
      const present = this.hitPoint(el);
      if (present) return present;
      el.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      return this.hitPoint(el);
    },
    focus(selector) {
      const el = this.find(selector);
      if (!el) return false;
      el.scrollIntoView({ block: "center" });
      const target = el.matches("input, textarea") ? el : el.querySelector("input, textarea") || el;
      target.focus();
      return true;
    },
  };
`;

async function run() {
  const scenariosArg = args.scenario;
  let scenarios = [];
  if (scenariosArg === "all") {
    const dir = resolve(ROOT, "docs/kich-ban");
    const files = (await readdir(dir).catch(() => [])).filter((f) => f.endsWith(".scenario.json"));
    for (const f of files) scenarios.push(JSON.parse(await readFile(join(dir, f), "utf8")));
  } else if (scenariosArg) {
    scenarios.push(JSON.parse(await readFile(resolve(ROOT, String(scenariosArg)), "utf8")));
  }

  let routes = DEFAULT_ROUTES;
  try {
    routes = JSON.parse(await readFile(resolve(ROOT, "docs/kich-ban/routes.json"), "utf8"));
  } catch {
    /* built-in list */
  }

  await mkdir(OUT, { recursive: true });
  const browser = await launchChrome();
  const { cdp } = browser;
  const results = [];
  const failures = [];

  const evaluate = async (expression) =>
    (await cdp("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }))
      .result.value;

  async function setViewport(vp) {
    await cdp("Emulation.setDeviceMetricsOverride", {
      width: vp.w,
      height: vp.h,
      deviceScaleFactor: vp.mobile ? 2 : 1,
      mobile: vp.mobile,
    });
  }

  async function prepare({ login, lang }) {
    await cdp("Page.navigate", { url: `${BASE}/login` });
    await wait(700);
    await evaluate(`localStorage.setItem("scw.onboarding","done"); localStorage.setItem("scw.language", ${JSON.stringify(lang)});`);
    if (login) {
      const { token, userId } = await demoLogin(login);
      await evaluate(
        `localStorage.setItem("scw.accessToken", ${JSON.stringify(token)}); localStorage.setItem("scw.session.userId", ${JSON.stringify(userId)});`,
      );
    } else {
      await evaluate(`localStorage.removeItem("scw.accessToken"); localStorage.removeItem("scw.session.userId");`);
    }
  }

  async function open(path) {
    await cdp("Page.navigate", { url: `${BASE}${path}` });
    await wait(1200);
    await evaluate(PAGE_HELPERS);
  }

  async function save(file) {
    const shot = await cdp("Page.captureScreenshot", { format: "png" });
    await writeFile(join(OUT, file), Buffer.from(shot.data, "base64"));
    return file;
  }

  async function poll(fn, ms = WAIT_MS) {
    const end = Date.now() + ms;
    for (;;) {
      const value = await fn();
      if (value) return value;
      if (Date.now() > end) return null;
      await wait(150);
    }
  }

  async function runStep(step) {
    const find = (sel) => `window.__shot && window.__shot.find(${JSON.stringify(sel)})`;
    if ("goto" in step) return open(step.goto);
    if ("wait" in step) return wait(Number(step.wait));
    if ("click" in step) {
      const pos = await poll(() => evaluate(`window.__shot.center(${JSON.stringify(step.click)})`));
      if (!pos) throw new Error(`click: no visible element for ${step.click}`);
      for (const type of ["mouseMoved", "mousePressed", "mouseReleased"])
        await cdp("Input.dispatchMouseEvent", { type, x: pos.x, y: pos.y, button: "left", clickCount: 1 });
      return wait(400);
    }
    if ("type" in step) {
      const ok = await poll(() => evaluate(`window.__shot.focus(${JSON.stringify(step.type.into)})`));
      if (!ok) throw new Error(`type: no visible field for ${step.type.into}`);
      await cdp("Input.insertText", { text: String(step.type.text) });
      return wait(250);
    }
    if ("press" in step) {
      const key = String(step.press);
      const code = { Enter: 13, Tab: 9, Escape: 27 }[key] ?? 0;
      for (const type of ["keyDown", "keyUp"])
        await cdp("Input.dispatchKeyEvent", { type, key, windowsVirtualKeyCode: code, text: key === "Enter" ? "\r" : undefined });
      return wait(400);
    }
    if ("waitFor" in step) {
      const found = await poll(() => evaluate(`!!(${find(step.waitFor)})`));
      if (!found) throw new Error(`waitFor: ${step.waitFor} not visible after ${WAIT_MS} ms`);
      return;
    }
    if ("expectText" in step) {
      const found = await poll(() => evaluate(`window.__shot.hasText(${JSON.stringify(step.expectText)})`));
      if (!found) throw new Error(`expectText: "${step.expectText}" not on the page`);
      return;
    }
    if ("expectNoText" in step) {
      await wait(600);
      const found = await evaluate(`window.__shot.hasText(${JSON.stringify(step.expectNoText)})`);
      if (found) throw new Error(`expectNoText: "${step.expectNoText}" is on the page`);
      return;
    }
    throw new Error(`Unknown step ${JSON.stringify(step)}`);
  }

  try {
    if (scenarios.length === 0) {
      // Route sweep: every route at every viewport, one screenshot each.
      for (const vpText of DEFAULT_VIEWPORTS) {
        const vp = parseViewport(vpText);
        await setViewport(vp);
        for (const route of routes) {
          await prepare({ login: route.auth === false ? undefined : DEFAULT_LOGIN, lang: DEFAULT_LANG });
          await open(route.path);
          const metrics = await evaluate(`(() => { const d = document.documentElement; return { overflowPx: d.scrollWidth - d.clientWidth, errorBoundary: document.body.innerText.includes("Unable to display this page") || document.body.innerText.includes("Không thể hiển thị") }; })()`);
          const file = await save(`${route.name}-${vp.key}.png`);
          const bad = (vp.mobile && metrics.overflowPx > 0) || metrics.errorBoundary;
          results.push({ route: route.path, viewport: vpText, file, ...metrics, ok: !bad });
          if (bad) failures.push(`${route.path} @ ${vpText}: ${JSON.stringify(metrics)}`);
        }
      }
    } else {
      for (const scenario of scenarios) {
        const viewports = (scenario.viewports ?? DEFAULT_VIEWPORTS).map(parseViewport);
        for (const vp of viewports) {
          await setViewport(vp);
          await prepare({
            login: scenario.login === null ? undefined : (scenario.login ?? DEFAULT_LOGIN),
            lang: scenario.lang ?? DEFAULT_LANG,
          });
          let n = 0;
          const record = { scenario: scenario.name, viewport: `${vp.w}x${vp.h}`, steps: [], ok: true };
          for (const step of scenario.steps) {
            n++;
            const label = JSON.stringify(step);
            try {
              if ("screenshot" in step) {
                const file = await save(`${scenario.name}-${vp.key}-${String(n).padStart(2, "0")}-${step.screenshot}.png`);
                record.steps.push({ n, step: label, ok: true, file });
              } else {
                await runStep(step);
                record.steps.push({ n, step: label, ok: true });
              }
            } catch (error) {
              const file = await save(`${scenario.name}-${vp.key}-${String(n).padStart(2, "0")}-FAIL.png`).catch(() => undefined);
              record.steps.push({ n, step: label, ok: false, error: error.message, file });
              record.ok = false;
              failures.push(`${scenario.name} @ ${vp.w}x${vp.h} step ${n} ${label}: ${error.message}`);
              break;
            }
          }
          results.push(record);
        }
      }
    }
  } finally {
    if (browser.pageErrors.length)
      console.error("Uncaught page errors:", [...new Set(browser.pageErrors)].slice(0, 5));
    await browser.close();
  }

  await writeFile(join(OUT, "screenshots-report.json"), JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results, null, 2));
  if (failures.length) {
    console.error("FAILED:\n" + failures.join("\n"));
    process.exitCode = 1;
  } else {
    console.log(`OK: ${results.length} result(s), screenshots in ${OUT}`);
  }
}

run().catch((error) => {
  console.error(error.message);
  process.exit(1);
});

import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as wait } from "node:timers/promises";

const web = new URL(process.env.WEB_URL || "http://127.0.0.1:5173");
if (
  !["127.0.0.1", "localhost"].includes(web.hostname) ||
  !["http:", "https:"].includes(web.protocol)
)
  throw new Error("Use a local web instance backed by the dev gateway.");
const auditor = process.env.AUDITOR_TOKEN;
const admin = process.env.ADMIN_TOKEN;
if (!auditor || !admin)
  throw new Error(
    "Set AUDITOR_TOKEN and ADMIN_TOKEN for local fixture accounts.",
  );
const output = resolve(
  process.env.SCREENSHOT_DIR || "node_modules/.cache/audit-screenshots",
);
const width = Number(process.env.SCREENSHOT_WIDTH || 1440);
if (!Number.isInteger(width) || width < 320 || width > 2560)
  throw new Error("Set SCREENSHOT_WIDTH to a whole number from 320 to 2560.");
const language = process.env.SCREENSHOT_LANGUAGE;
if (language && !["en", "vi"].includes(language))
  throw new Error("Set SCREENSHOT_LANGUAGE to en or vi.");
const profile = await mkdtemp(join(tmpdir(), "scw-audit-screens-"));
const child = spawn(
  process.env.CHROME_BIN || "google-chrome",
  [
    "--headless",
    "--no-first-run",
    "--window-size=1440,1000",
    "--remote-debugging-port=0",
    "--user-data-dir=" + profile,
    "about:blank",
  ],
  { stdio: "ignore", windowsHide: true },
);
let childError;
child.once("error", (error) => {
  childError = error;
});
let ws;

async function until(read, detail) {
  for (let tries = 0; tries < 100; tries++) {
    if (childError) throw childError;
    const result = await read();
    if (result) return result;
    await wait(200);
  }
  throw new Error(detail);
}

try {
  const port = await until(async () => {
    const content = await readFile(
      join(profile, "DevToolsActivePort"),
      "utf8",
    ).catch(() => "");
    return content.split("\n")[0];
  }, "Could not start Chrome");
  const tabs = await fetch("http://127.0.0.1:" + port + "/json/list").then(
    (res) => res.json(),
  );
  const tab = tabs.find((target) => target.type === "page");
  if (!tab) throw new Error("Chrome opened no page");
  ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolveOpen, reject) => {
    ws.addEventListener("open", resolveOpen, { once: true });
    ws.addEventListener("error", reject, { once: true });
  });
  let nextId = 0;
  async function devtools(method, params = {}) {
    const id = ++nextId;
    return new Promise((resolveCall, reject) => {
      function receive(message) {
        const reply = JSON.parse(message.data);
        if (reply.id !== id) return;
        clearTimeout(timer);
        ws.removeEventListener("message", receive);
        if (reply.error) reject(new Error(reply.error.message));
        else resolveCall(reply.result);
      }
      const timer = setTimeout(() => {
        ws.removeEventListener("message", receive);
        reject(new Error("Chrome command timed out: " + method));
      }, 8000);
      ws.addEventListener("message", receive);
      ws.send(JSON.stringify({ id, method, params }));
    });
  }
  const scriptErrors = [];
  ws.addEventListener("message", (message) => {
    const event = JSON.parse(message.data);
    if (event.method === "Runtime.exceptionThrown") {
      const detail = event.params.exceptionDetails;
      scriptErrors.push(
        detail.exception?.description?.split("\n")[0] ?? detail.text,
      );
    }
  });
  await devtools("Runtime.enable");
  await devtools("Page.enable");
  await devtools("Emulation.setDeviceMetricsOverride", {
    width,
    height: width < 576 ? 844 : 1000,
    deviceScaleFactor: 1,
    mobile: width < 576,
  });
  await mkdir(output, { recursive: true });
  let installed;
  for (const [name, token] of [
    ["entries", auditor],
    ["integrity", auditor],
    ["dlq", admin],
    ["overview", admin],
    ["notifications", admin],
  ]) {
    if (installed)
      await devtools("Page.removeScriptToEvaluateOnNewDocument", {
        identifier: installed,
      });
    const claims = JSON.parse(Buffer.from(token.split(".")[1], "base64url"));
    if (typeof claims.sub !== "string")
      throw new Error("The access token must identify a user.");
    const script =
      "if (location.origin === " +
      JSON.stringify(web.origin) +
      ") { localStorage.setItem('scw.accessToken'," +
      JSON.stringify(token) +
      ");" +
      "localStorage.setItem('scw.session.userId'," +
      JSON.stringify(claims.sub) +
      "); localStorage.setItem('scw.onboarding','done');" +
      (language
        ? `localStorage.setItem('scw.language',${JSON.stringify(language)});`
        : "") +
      "}";
    installed = (
      await devtools("Page.addScriptToEvaluateOnNewDocument", {
        source: script,
      })
    ).identifier;
    const path = "/audit/" + name;
    await devtools("Page.navigate", { url: new URL(path, web).href });
    const contentSelector =
      {
        overview: ".statistic-item",
        notifications: "ul[aria-label] li",
      }[name] ?? 'table, [data-testid="mobile-cards"]';
    let pageState;
    try {
      await until(async () => {
        const result = await devtools("Runtime.evaluate", {
          expression: `(() => {
            const body = document.querySelector('[data-testid="page-body"]');
            return {
              path: location.pathname,
              ready: document.readyState,
              title: document.title,
              heading: !!document.querySelector("h1"),
              content: !!body,
              dataShown: !!body?.querySelector(${JSON.stringify(contentSelector)}),
              failed: !!body?.querySelector(".ant-alert-error"),
              overflow: document.documentElement.scrollWidth - window.innerWidth
            };
          })()`,
          returnByValue: true,
        });
        pageState = result.result.value;
        return (
          pageState?.path === path &&
          pageState.heading &&
          pageState.content &&
          pageState.dataShown &&
          !pageState.failed
        );
      }, "Audit screen did not load: " + name);
    } catch (error) {
      throw new Error(
        error.message +
          " " +
          JSON.stringify({ pageState, scriptErrors: scriptErrors.slice(-3) }),
        {
          cause: error,
        },
      );
    }
    if (width < 576 && pageState.overflow > 1)
      throw new Error(`Audit screen overflows at ${width}px: ${name}`);
    const screenshot = await devtools("Page.captureScreenshot", {
      format: "png",
      captureBeyondViewport: false,
    });
    await writeFile(
      join(output, name + ".png"),
      Buffer.from(screenshot.data, "base64"),
    );
    console.log(name + ".png");
  }
} finally {
  if (child.pid && child.exitCode === null && child.signalCode === null) {
    const exited = new Promise((resolveExit) =>
      child.once("exit", resolveExit),
    );
    if (ws?.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ id: -1, method: "Browser.close" }));
    }
    await Promise.race([exited, wait(1500)]);
    if (child.exitCode === null && child.signalCode === null) child.kill();
    await Promise.race([exited, wait(1500)]);
  }
  ws?.close();
  await rm(profile, {
    recursive: true,
    force: true,
    maxRetries: 8,
    retryDelay: 250,
  }).catch((error) =>
    console.warn("Temporary Chrome profile could not be removed:", error.code),
  );
}

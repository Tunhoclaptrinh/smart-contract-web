import { spawn } from "node:child_process";
import { mkdir, readFile, writeFile, realpath, rm } from "node:fs/promises";
import { resolve, join, sep, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
const frontendRoot = fileURLToPath(new URL("../../../../", import.meta.url));
const root = resolve(
  process.env.TV3_BROWSER_DATA_DIR ??
    resolve(frontendRoot, "../.local-backups/signing-browser"),
);
const output = join(root, "signing-ui-evidence");
await mkdir(output, { recursive: true });
const { contractId } = JSON.parse(
  await readFile(join(root, "fixture.json"), "utf8"),
);
const web = process.env.TV3_WEB_URL ?? "http://127.0.0.1:5175";
const profile = join(root, `signing-chrome-${Date.now()}`);
const chrome = spawn(
  process.env.CHROME_BIN ??
    (process.platform === "win32"
      ? "C:/Program Files/Google/Chrome/Application/chrome.exe"
      : "google-chrome"),
  [
    "--headless",
    "--no-first-run",
    "--remote-debugging-port=0",
    `--user-data-dir=${profile}`,
    "about:blank",
  ],
  { stdio: "ignore", windowsHide: true },
);
let ws;
let next = 0;
const errors = [];
const checks = [];
let lastStep = "launch";
try {
  let port;
  for (let n = 0; n < 80 && !port; n++) {
    port = (
      await readFile(join(profile, "DevToolsActivePort"), "utf8").catch(
        () => "",
      )
    ).split("\n")[0];
    if (!port) await delay(150);
  }
  if (!port) throw new Error("Chrome did not start");
  const listTabs = () =>
    fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json());
  const connect = async (tab) => {
    const socket = new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise((ok, fail) => {
      socket.addEventListener("open", ok, { once: true });
      socket.addEventListener("error", fail, { once: true });
    });
    socket.addEventListener("message", (message) => {
      const event = JSON.parse(message.data);
      if (event.method === "Runtime.exceptionThrown")
        errors.push(
          event.params.exceptionDetails.exception?.description ?? "Exception",
        );
    });
    return socket;
  };
  const contractTab = (await listTabs()).find((tab) => tab.type === "page");
  const contractSocket = await connect(contractTab);
  ws = contractSocket;
  const cdp = (method, params = {}) =>
    new Promise((ok, fail) => {
      const socket = ws;
      const id = ++next;
      const timer = setTimeout(() => {
        socket.removeEventListener("message", handle);
        fail(new Error(`CDP timeout ${method}`));
      }, 20000);
      function handle(message) {
        const reply = JSON.parse(message.data);
        if (reply.id !== id) return;
        clearTimeout(timer);
        socket.removeEventListener("message", handle);
        reply.error ? fail(new Error(reply.error.message)) : ok(reply.result);
      }
      socket.addEventListener("message", handle);
      socket.send(JSON.stringify({ id, method, params }));
    });
  const evaluate = async (expression) => {
    const result = await cdp("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (result.exceptionDetails)
      throw new Error(
        result.exceptionDetails.exception?.description ?? "Evaluation failed",
      );
    return result.result.value;
  };
  const until = async (expression) => {
    for (let i = 0; i < 100; i++) {
      if (await evaluate(expression)) return;
      await delay(200);
    }
    throw new Error(`Timed out at ${lastStep}: ${expression}`);
  };
  const open = async (path) => {
    lastStep = `open ${path}`;
    await cdp("Page.navigate", { url: web + path });
    await delay(700);
  };
  const click = async (selector) => {
    lastStep = `click ${selector}`;
    await until(`!!document.querySelector(${JSON.stringify(selector)})`);
    // Let modal/viewport transitions finish before choosing a physical click point.
    await delay(450);
    const point = await evaluate(
      `(()=>{const el=document.querySelector(${JSON.stringify(selector)});el.scrollIntoView({block:'center'});const r=el.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};})()`,
    );
    for (const type of ["mouseMoved", "mousePressed", "mouseReleased"])
      await cdp("Input.dispatchMouseEvent", {
        type,
        ...point,
        button: "left",
        clickCount: 1,
      });
    await delay(300);
  };
  const capture = async (name) => {
    for (const width of [1280, 390]) {
      await cdp("Emulation.setDeviceMetricsOverride", {
        width,
        height: 900,
        deviceScaleFactor: 1,
        mobile: width < 700,
      });
      await delay(600);
      const overflow = await evaluate(
        "document.documentElement.scrollWidth-document.documentElement.clientWidth",
      );
      checks.push({ screen: name, width, overflow });
      const image = await cdp("Page.captureScreenshot", {
        format: "png",
        captureBeyondViewport: false,
      });
      await writeFile(
        join(output, `${name}-${width}.png`),
        Buffer.from(image.data, "base64"),
      );
    }
    await cdp("Emulation.setDeviceMetricsOverride", {
      width: 1280,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await delay(300);
  };
  const login = async (email) => {
    const response = await fetch(web + "/api/v1/auth/demo-login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email }),
    });
    if (!response.ok) throw new Error(`Login HTTP ${response.status}`);
    const { data } = await response.json();
    await open("/login");
    await evaluate(
      `localStorage.setItem('scw.accessToken',${JSON.stringify(data.accessToken ?? data.token)});localStorage.setItem('scw.session.userId',${JSON.stringify(data.user.id)});localStorage.setItem('scw.language','vi');localStorage.setItem('scw.onboarding','done');`,
    );
  };
  await cdp("Page.enable");
  await cdp("Runtime.enable");
  await cdp("Emulation.setDeviceMetricsOverride", {
    width: 1280,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await login("owner@novaan.vn");
  await open("/signing");
  await click('a[href="/signing/new"]');
  await until(
    'document.body.innerText.includes("Hợp đồng đã thống nhất, sẵn sàng tạo phiên ký")',
  );
  await capture("create-session");
  await click(`a[href="/contracts/${contractId}/sign-positions"]`);
  await until(
    '!!document.querySelector("canvas[data-testid=real-pdf-page]") && document.querySelector("canvas[data-testid=real-pdf-page]").width>0 && !document.querySelector("[data-pagearea] .ant-spin")',
  );
  await click("[data-testid=signature-fit-page]");
  await capture("positions");
  await click("[data-testid=positions-suggest]");
  await until(
    '!!document.querySelector("[data-testid=positions-save]:not(:disabled)")',
  );
  await capture("positions-suggested");
  await click("[data-testid=positions-save]");
  await click("[data-testid=positions-preview-confirm]");
  await until('location.pathname.endsWith("/signing")');
  await until('document.body.innerText.includes("Ký ngay")');
  await capture("sequence");
  await open(`/contracts/${contractId}/signing/1`);
  await until(
    '!!document.querySelector("[data-testid=sign-now]:not(:disabled)")',
  );
  await capture("method");
  const deviceLink = "[data-testid=remote-open-device]";
  // Optional visual fixtures cover device UI without changing provider configuration.
  // All device responses below are mocked in this browser only, then disabled before real signing.
  if (process.env.TV3_VISUAL_DEVICE_MOCK === "1") {
    let mockApproved = false;
    const requestHandler = (message) => {
      const event = JSON.parse(message.data);
      if (event.method !== "Fetch.requestPaused") return;
      const request = event.params;
      const sign = new URL(request.request.url).pathname.endsWith("/sign");
      if (!sign && request.request.method === "POST") mockApproved = true;
      const data = sign
        ? { status: "PENDING_PROVIDER", requestId: "visual-fixture" }
        : request.request.method === "POST"
          ? { status: "APPROVED" }
          : {
              status: mockApproved ? "APPROVED" : "PENDING",
              method: "VIETTEL_MYSIGN",
              confirmationMode: "MESSAGE_OTP",
              transactionId: "visual-device",
              code: new URL(request.request.url).searchParams.has("view")
                ? undefined
                : "1234",
              expiresAt: new Date(Date.now() + 120000).toISOString(),
            };
      void cdp("Fetch.fulfillRequest", {
        requestId: request.requestId,
        responseCode: sign ? 202 : 200,
        responseHeaders: [{ name: "Content-Type", value: "application/json" }],
        body: Buffer.from(JSON.stringify({ success: true, data })).toString(
          "base64",
        ),
      }).catch((error) => errors.push(error.message));
    };
    ws.addEventListener("message", requestHandler);
    await cdp("Fetch.enable", {
      patterns: [
        {
          urlPattern: "*/api/v1/signing-sessions/*/steps/*/sign",
          requestStage: "Request",
        },
        {
          urlPattern: "*/api/v1/signing-sessions/*/steps/*/challenge*",
          requestStage: "Request",
        },
      ],
    });
    // Keep the mocked requests on this CDP target and exercise the blocked-popup link.
    await evaluate("window.open = () => null");
    await click("[data-testid=sign-now]");
    await until('!!document.querySelector("[data-testid=remote-open-device]")');
    await capture("mock-device-waiting");
    await open(
      await evaluate(
        `document.querySelector('${deviceLink}').getAttribute('href')`,
      ),
    );
    await until(
      'document.querySelector("[data-testid=device-code]")?.textContent === "1234"',
    );
    await click("[data-testid=device-panel] details summary");
    await capture("mock-device-request");
    await click("#signing-device-code input:not(:disabled)");
    await cdp("Input.insertText", { text: "1234" });
    await click("[data-testid=device-confirm-code]:not(:disabled)");
    await until(
      'document.body.innerText.includes("Đã duyệt yêu cầu. Đang chờ hệ thống hoàn tất chữ ký.")',
    );
    await capture("mock-device-approved-waiting");
    await cdp("Fetch.disable");
    ws.removeEventListener("message", requestHandler);
    await open(`/contracts/${contractId}/signing/1`);
    await until(
      '!!document.querySelector("[data-testid=sign-now]:not(:disabled)")',
    );
  }
  const confirmOnDevice = async (stepNo) => {
    await click("[data-testid=sign-now]");
    let deviceTab;
    for (let i = 0; i < 60 && !deviceTab; i++) {
      deviceTab = (await listTabs()).find(
        (tab) =>
          tab.type === "page" &&
          tab.id !== contractTab.id &&
          tab.url.startsWith(web + "/device/confirm/"),
      );
      if (!deviceTab) await delay(150);
    }
    if (!deviceTab)
      throw new Error(
        "Sending the signing request did not open its device tab",
      );
    ws = await connect(deviceTab);
    await cdp("Page.enable");
    await cdp("Runtime.enable");
    await until('!!document.querySelector("[data-confirmation-mode]")');
    await capture(`device-confirm-step-${stepNo}`);
    const mode = await evaluate(
      'document.querySelector("[data-confirmation-mode]").dataset.confirmationMode',
    );
    if (mode === "APP_APPROVAL") {
      await click("[data-testid=device-confirm-code]:not(:disabled)");
    } else {
      let pin = "1234";
      if (mode === "TOKEN_PIN") {
        await click("[data-testid=device-insert-token]");
      } else {
        await click("[data-testid=device-panel] details summary");
        pin = await evaluate(
          'document.querySelector("[data-testid=device-code]").textContent',
        );
      }
      await click("#signing-device-code input:not(:disabled)");
      await cdp("Input.insertText", { text: pin });
      await click("[data-testid=device-confirm-code]:not(:disabled)");
    }
    await until('!!document.querySelector("[data-testid=device-result]")');
    await capture(`device-signed-step-${stepNo}`);
    ws.close();
    ws = contractSocket;
    await cdp("Target.closeTarget", { targetId: deviceTab.id });
    await cdp("Page.bringToFront");
  };
  await confirmOnDevice(1);
  await until('location.pathname.endsWith("/signing")');
  await login("supplier@phuminh.vn");
  await open(`/contracts/${contractId}/signing/2`);
  await until(
    '!!document.querySelector("[data-testid=sign-now]:not(:disabled)")',
  );
  await confirmOnDevice(2);
  await until('location.pathname.endsWith("/signing")');
  await until(
    'document.querySelector("[data-testid=wizard-steps]")?.dataset.currentStep === "EFFECTIVE"',
  );
  await until(
    '[...document.querySelectorAll("[class*=cardStatus]")].filter(el=>el.textContent.includes("Hợp lệ")).length >= 2',
  );
  await capture("effective");
  await open(`/verify/${contractId}`);
  await until('!!document.querySelector("[data-testid=verification-layout]")');
  await until(
    '[...document.querySelectorAll("[class*=cardStatus]")].filter(el=>el.textContent.includes("Hợp lệ")).length >= 2',
  );
  await capture("verification");
  await open("/device");
  await until('document.body.innerText.includes("Mã phiên ký hoặc hợp đồng")');
  await capture("device");
  await open("/public/verify");
  await until('!!document.querySelector("[data-testid=public-verify-hash]")');
  await capture("public");
  if (errors.length)
    throw new Error(`Browser exceptions: ${errors.join("; ")}`);
  if (checks.some((check) => check.overflow > 1))
    throw new Error("Horizontal page overflow");
  await writeFile(
    join(output, "result.json"),
    JSON.stringify(
      {
        passed: true,
        contractId,
        mockDeviceScreens: process.env.TV3_VISUAL_DEVICE_MOCK === "1",
        checks,
        errors,
      },
      null,
      2,
    ),
  );
  console.log(JSON.stringify({ passed: true, contractId, checks, errors }));
} catch (error) {
  if (ws?.readyState === 1) {
    const id = ++next;
    const reply = new Promise((ok) => {
      const handle = (event) => {
        const value = JSON.parse(event.data);
        if (value.id === id) {
          ws.removeEventListener("message", handle);
          ok(value);
        }
      };
      ws.addEventListener("message", handle);
      setTimeout(() => ok(null), 3000);
    });
    ws.send(
      JSON.stringify({
        id,
        method: "Page.captureScreenshot",
        params: { format: "png" },
      }),
    );
    const result = await reply;
    if (result?.result?.data)
      await writeFile(
        join(output, "failure.png"),
        Buffer.from(result.result.data, "base64"),
      );
  }
  await writeFile(
    join(output, "failure.json"),
    JSON.stringify(
      { lastStep, message: error.message, checks, errors },
      null,
      2,
    ),
  );
  console.error(
    JSON.stringify({ lastStep, message: error.message, checks, errors }),
  );
  process.exitCode = 1;
} finally {
  ws?.close();
  chrome.kill();
  await delay(500);
  const verified = await realpath(profile).catch(() => null);
  if (
    verified &&
    resolve(verified).startsWith(resolve(root) + sep) &&
    basename(verified).startsWith("signing-chrome-")
  )
    await rm(verified, { recursive: true, force: true }).catch(() => {});
}

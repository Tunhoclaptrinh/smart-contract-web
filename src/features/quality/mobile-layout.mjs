/**
 * Headless Chrome 390x844 mobile viewport check + screenshot capture.
 *
 * Serves `dist/` alongside an in-process mock `/api/v1` stub so all routes render realistic
 * data without external backends, verifies `scrollWidth <= clientWidth` (no horizontal
 * overflow), checks mobile navigation collapse and button sizing, and saves screenshots to
 * `docs/bao-cao/anh-giao-dien/`.
 */
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { extname, join, resolve } from "node:path";
import { setTimeout as wait } from "node:timers/promises";

const ROOT = process.cwd();
const DIST_DIR = resolve(ROOT, "dist");
const CDP_TIMEOUT_MS = 45_000;
const OUT_DIR = resolve(
  ROOT,
  process.env.MOBILE_SCREENSHOT_DIR || "docs/bao-cao/anh-giao-dien",
);
const selectedPaths = new Set(
  process.env.MOBILE_ROUTES?.split(",").filter(Boolean) ?? [],
);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml",
  ".png": "image/png",
};

const FIXTURE_USER = {
  id: "u-owner",
  email: "owner@novaan.vn",
  displayName: "Nguyễn Văn An",
  role: "CONTRACT_OWNER",
  organizationId: "B010",
  roleChipOrganization: "Nova An Business JSC",
  partyId: "B010",
  title: "Giám đốc dự án",
  permissions: [
    "organizations:read",
    "contracts:read",
    "engine:read",
    "payments:transfer",
    "contracts:draft-write",
    "contracts:digitize",
    "contract-templates:read",
    "execution:read",
    "milestones:read",
    "tasks:read",
    "evidence:submit",
    "disputes:read",
    "disputes:open",
    "audit-entries:read",
    "audit:read",
    "audit-entries:verify",
    "anchors:read",
    "exceptions:read",
    "notifications:read",
  ],
};

const AUDIT_USER = {
  ...FIXTURE_USER,
  id: "u-auditor",
  email: "auditor@scw.vn",
  displayName: "Kiểm toán viên",
  role: "AUDITOR",
  permissions: [
    "audit-entries:read",
    "audit:export",
    "audit-entries:verify",
    "anchors:read",
  ],
};

const SYSTEM_ADMIN = {
  ...FIXTURE_USER,
  id: "u-system-admin",
  email: "sysadmin@scw.vn",
  displayName: "Quản trị viên hệ thống",
  role: "SYSTEM_ADMIN",
  permissions: ["dlq:manage"],
};
const usersByToken = {
  "mock-auditor": AUDIT_USER,
  "mock-system-admin": SYSTEM_ADMIN,
  "mock-token": FIXTURE_USER,
};

const EXECUTION = {
  id: "c-1",
  code: "B010-2026-0001",
  title: "Cung cấp hệ thống máy chủ",
  valueVnd: "1250500000",
  buyer: { name: "Nova An Business JSC" },
  supplier: { name: "Công ty TNHH Hạ tầng Số" },
  lifecycle: "ACTIVE",
};
const MILESTONE = {
  id: "m-1",
  contractId: EXECUTION.id,
  sequence: 1,
  name: "Bàn giao máy chủ",
  dueDate: "2026-12-15",
  plannedVnd: "1250500000",
  status: "WAITING_EVIDENCE",
  pending: [
    {
      key: "EVIDENCE:DELIVERY",
      kind: "EVIDENCE",
      state: "BLOCKING",
      side: "SUPPLIER",
      subject: "DELIVERY",
    },
  ],
};

const REVIEW_CONTRACT = {
  id: "c-1",
  code: "B010-2026-0001",
  title: "Cung cấp hệ thống máy chủ và thiết bị mạng",
  state: "IN_REVIEW",
  type: "GOODS_SUPPLY",
  organizationId: "B010",
  supplierId: "S015",
  buyerName: "Nova An Business JSC",
  supplierName: "Phú Minh Technology JSC",
  ruleSetId: "R_GOODS_STD",
  ruleSetVersion: "1.0.0",
  valueVnd: "1250500000",
  startDate: "2026-12-01",
  endDate: "2027-06-30",
  version: 2,
  updatedAt: "2026-11-28T10:00:00.000Z",
  templateId: "BUYER_FIRST",
  templateVersion: 1,
  workflowTemplate: "WF_GOODS_4STAGE",
  reviewerId: null,
  approvalPolicy: "SINGLE_BUYER_APPROVAL",
  legalProfile: "COMMERCIAL",
  graceDays: 5,
  penaltyRatePct: "0.10",
  maxPenaltyPct: "8.00",
  paymentTermDays: 30,
  latePaymentRatePct: "10.00",
  signers: [{ party: "BUYER", userId: "u-owner" }],
  milestones: [
    {
      sequence: 1,
      type: "SIGNING",
      name: "Ký hợp đồng",
      paymentPercent: "20.00",
      plannedVnd: "250100000",
      dueDate: "2026-12-12",
      eventTypes: ["CONTRACT_SIGNED"],
      latePenalty: false,
      approval: "CONTRACT",
      source: "WORKFLOW",
    },
    {
      sequence: 2,
      type: "DELIVERY",
      name: "Giao hàng",
      paymentPercent: "80.00",
      plannedVnd: "1000400000",
      dueDate: "2027-03-12",
      eventTypes: ["DELIVERY", "INVOICE"],
      latePenalty: true,
      approval: "CONTRACT",
      source: "WORKFLOW",
    },
  ],
  members: [
    {
      userId: "u-owner",
      party: "BUYER",
      duties: [{ sequence: 1, duty: "EXECUTOR" }],
    },
  ],
  confirmations: [],
  changeRequest: null,
  cancelReason: null,
  activatedAt: null,
  createdAt: "2026-11-28T10:00:00.000Z",
};

function apiStub(urlPath, user) {
  const path = urlPath.replace(/^\/api\/v1/, "").split("?")[0];
  if (path === "/auth/me") return { success: true, data: user };
  if (path === "/permissions/effective")
    return {
      success: true,
      data: {
        version: 1,
        roles: [user.role],
        maxScope: { [user.role]: "all" },
        modules: [
          {
            key: "mobile",
            permissions: user.permissions.map((key) => ({
              key,
              grants: { [user.role]: "all" },
            })),
          },
        ],
      },
    };
  if (path === "/auth/providers")
    return { success: true, data: { providers: ["github", "google"] } };
  if (path === "/auth/demo-accounts")
    return {
      success: true,
      data: { enabled: false, accounts: [], organizations: [] },
    };
  if (path === "/auth/oauth/links")
    return {
      success: true,
      data: {
        hasPassword: true,
        links: [
          {
            provider: "github",
            email: "owner@github.test",
            displayName: "An Owner",
            linkedAt: "2026-12-01T00:00:00Z",
          },
        ],
      },
    };
  if (path === "/contracts")
    return {
      success: true,
      data: {
        items: [
          {
            id: "c-1",
            code: "B010-2026-0001",
            title: "Cung cấp hệ thống máy chủ và thiết bị mạng",
            state: "DRAFT",
            type: "GOODS_SUPPLY",
            organizationId: "B010",
            supplierId: "S015",
            valueVnd: "1250500000",
            startDate: "2026-12-01",
            endDate: "2027-06-30",
            version: 1,
            updatedAt: "2026-11-28T10:00:00.000Z",
          },
        ],
        total: 1,
        page: 1,
        pageSize: 10,
      },
    };
  // TV2: one contract in review, its thread and the templates, for the review and drafting pages.
  if (path === "/contracts/c-1")
    return { success: true, data: REVIEW_CONTRACT };
  if (path === "/contracts/c-1/comments") return { success: true, data: [] };
  if (path === "/templates")
    return {
      success: true,
      data: {
        contractTemplates: [
          {
            id: "BUYER_FIRST",
            version: 1,
            name: "Bên mua ký trước",
            active: true,
            contractType: "GOODS_SUPPLY",
            ruleSetId: "R_GOODS_STD",
            ruleSetVersion: "1.0.0",
            signerRoles: "CONTRACT_OWNER;SUPPLIER",
            valueVnd: "1000000000",
            approvalPolicy: "SINGLE_BUYER_APPROVAL",
            graceDays: 5,
            penaltyRatePct: "0.10",
            maxPenaltyPct: "8.00",
          },
        ],
        workflows: [],
      },
    };
  if (path === "/executions")
    return {
      success: true,
      data: {
        items: [
          {
            id: "c-1",
            code: "B010-2026-0001",
            title: "Cung cấp hệ thống máy chủ",
            valueVnd: "1250500000",
            buyer: { name: "Nova An Business JSC" },
            supplier: { name: "Công ty TNHH Hạ tầng Số" },
          },
        ],
        total: 1,
        page: 1,
        limit: 10,
      },
    };
  if (path === "/payment-orders")
    return {
      success: true,
      data: {
        items: [
          {
            id: "9f3c1d8e-0000-4000-8000-000000000001",
            version: 1,
            createdAt: "2026-12-02T03:00:00.000Z",
            updatedAt: "2026-12-02T03:00:00.000Z",
            organizationId: "B010",
            createdBy: "u-owner",
            members: [{ userId: "u-owner" }],
            contractId: "c-1",
            milestoneId: "c-1:1",
            amountVnd: "1250500000",
            decision: {
              evaluationId: "ev-1",
              decision: "RELEASE",
              decisionSha256: "a".repeat(64),
            },
            status: "APPROVED",
          },
        ],
        total: 1,
        page: 1,
        limit: 20,
        totalPages: 1,
      },
    };
  if (path === "/executions/c-1")
    return {
      success: true,
      data: { contract: EXECUTION, milestones: [MILESTONE] },
    };
  if (path === "/milestones/m-1") return { success: true, data: MILESTONE };
  if (
    path === "/milestones/m-1/evidence" ||
    path === "/milestones/m-1/disputes"
  )
    return { success: true, data: [] };

  if (path === "/audit/overview")
    return {
      success: true,
      data: {
        unreadNotifications: 2,
        auditEntries: user.permissions.includes("audit-entries:read")
          ? 12
          : null,
        deadLetters: user.permissions.includes("dlq:manage") ? 1 : null,
      },
    };
  if (path === "/exceptions")
    return {
      success: true,
      data: {
        items: [
          {
            contract: { ...EXECUTION, origin: "SEED" },
            milestone: { ...MILESTONE, status: "ON_HOLD" },
            state: "OPEN",
            reasonCode: "UNAUTHORIZED_EVENT",
            candidates: [
              {
                id: "long-exception-event-fixture-1",
                eventType: "DELIVERY",
                documentId: "BIEN-BAN-GIAO-HANG-000001",
              },
            ],
            requests: [],
            canPropose: true,
            canDecide: false,
            evaluation: null,
          },
        ],
        total: 1,
        scopeTotal: 1,
        page: 1,
        limit: 20,
        totalPages: 1,
        facets: { state: [{ value: "OPEN", count: 1 }] },
      },
    };
  if (path === "/audit-entries") {
    return {
      success: true,
      data: {
        items: [
          {
            id: "audit-item",
            source: "audit",
            eventSource: "decision",
            seq: 1,
            action: "decision.made",
            resource: "evaluations",
            recordId: "evaluation-1",
            createdAt: "2026-12-03T03:00:00Z",
          },
        ],
        total: 1,
        page: 1,
        limit: 20,
        totalPages: 1,
      },
    };
  }
  if (path === "/executions/c-1")
    return {
      success: true,
      data: {
        milestones: [
          {
            id: "m-1",
            contractId: "c-1",
            sequence: 1,
            dueDate: "2026-12-15",
            plannedVnd: "1250500000",
            status: "PENDING_EVALUATION",
            pending: [],
          },
        ],
      },
    };
  if (path === "/audit/verify")
    return {
      success: true,
      data: {
        chains: [
          {
            source: "identity",
            ok: true,
            sealed: 4,
            unsealed: 1,
            head: { seq: 4, hash: "a".repeat(64) },
            firstBroken: null,
            anchor: "MATCH",
            attestation: "VERIFIED",
          },
        ],
      },
    };
  if (path === "/audit/anchors")
    return {
      success: true,
      data: { items: [], total: 0, page: 1, limit: 10, totalPages: 0 },
    };
  if (path === "/tasks")
    return {
      success: true,
      data: {
        items: [
          {
            id: "t-1",
            kind: "EVIDENCE",
            group: "MINE",
            contractId: "c-1",
            contractTitle: "Cung cấp hệ thống máy chủ",
            milestoneId: "m-1",
            sequence: 1,
            dueDate: "2026-12-15",
            href: "/execution/contracts/c-1",
            overdueDays: 0,
            badge: null,
          },
        ],
        total: 1,
        page: 1,
        limit: 10,
      },
    };
  if (path === "/notifications")
    return {
      success: true,
      data: {
        items:
          user === AUDIT_USER
            ? [
                {
                  id: "notice-1",
                  type: "decision.made",
                  subject: {
                    resource: "evaluations",
                    id: "evaluation-with-a-long-trace-reference",
                  },
                  createdAt: "2026-12-03T03:00:00Z",
                  readAt: null,
                },
              ]
            : [],
        total: user === AUDIT_USER ? 1 : 0,
        page: 1,
        limit: 20,
        totalPages: 1,
      },
    };
  if (path === "/dlq")
    return {
      success: true,
      data: {
        items: [
          {
            id: "dead-1",
            queue: "execution.contracts",
            eventType: "contract.activated",
            eventId: "31c40a19-f2cc-4db0-ab39-7a107c4eae69",
            attempts: 3,
            parkedAt: null,
            replayable: true,
          },
        ],
        total: 1,
        page: 1,
        limit: 20,
        totalPages: 1,
      },
    };
  if (path === "/rule-sets")
    return {
      success: true,
      data: [
        {
          id: "R_SERVICE_STD",
          version: "1",
          status: "PUBLISHED",
          sha256: "f".repeat(64),
          createdAt: "2026-12-01T00:00:00.000Z",
          publishedAt: "2026-12-01T00:05:00.000Z",
          scopes: {
            "R_SERVICE_STD:SERVICE_COMPLETED": {
              milestoneType: "SERVICE_COMPLETED",
              rules: [
                {
                  rule_id: "R1",
                  priority: "10",
                  condition_expression: "all_required_conditions_met == True",
                  decision: "RELEASE",
                  reason_code: "ALL_CONDITIONS_MET",
                  penalty_amount_formula: "0",
                  payable_amount_formula: "planned_vnd",
                  release_rule_code: "REL",
                  active: "TRUE",
                },
              ],
            },
          },
        },
      ],
    };
  if (path === "/workflow/tasks/getTaskInbox")
    return { success: true, data: [] };
  if (path === "/workflow/tasks/getPendingTaskCount")
    return { success: true, data: 0 };
  if (path.startsWith("/workflow/")) return { success: true, data: [] };
  return { success: true, data: { items: [], total: 0 } };
}

const server = createServer(async (req, res) => {
  const reqUrl = req.url || "/";
  if (reqUrl.startsWith("/api/v1")) {
    res.writeHead(200, { "Content-Type": "application/json" });
    const user =
      usersByToken[req.headers.authorization?.replace("Bearer ", "")] ??
      FIXTURE_USER;
    res.end(JSON.stringify(apiStub(reqUrl, user)));
    return;
  }
  const clean = reqUrl.split("?")[0];
  const candidate = resolve(
    DIST_DIR,
    clean === "/" ? "index.html" : `.${clean}`,
  );
  try {
    const file = await readFile(candidate);
    res.writeHead(200, {
      "Content-Type": MIME[extname(candidate)] || "application/octet-stream",
    });
    res.end(file);
  } catch {
    const html = await readFile(join(DIST_DIR, "index.html"));
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(html);
  }
});

await new Promise((done) => server.listen(0, "127.0.0.1", done));
const { port: httpPort } = server.address();
const baseUrl = `http://127.0.0.1:${httpPort}`;

await mkdir(OUT_DIR, { recursive: true });
const profile = await mkdtemp(join(tmpdir(), "scw-mobile-"));
const chrome = spawn(
  process.env.CHROME_BIN || "google-chrome",
  [
    "--headless",
    "--no-sandbox",
    "--no-first-run",
    "--window-size=390,844",
    "--remote-debugging-port=0",
    `--user-data-dir=${profile}`,
    "about:blank",
  ],
  { stdio: "ignore", windowsHide: true },
);

let childError;
chrome.once("error", (err) => {
  childError = err;
});

async function until(read, detail) {
  for (let i = 0; i < 100; i++) {
    if (childError) throw childError;
    const val = await read();
    if (val) return val;
    await wait(150);
  }
  throw new Error(detail);
}

let ws;
try {
  const cdpPort = await until(async () => {
    const txt = await readFile(
      join(profile, "DevToolsActivePort"),
      "utf8",
    ).catch(() => "");
    return txt.split("\n")[0];
  }, "Chrome DevTools port did not appear");

  const tabs = await fetch(`http://127.0.0.1:${cdpPort}/json/list`).then((r) =>
    r.json(),
  );
  const tab = tabs.find((t) => t.type === "page");
  if (!tab) throw new Error("No Chrome page target");

  ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolveOpen, rejectOpen) => {
    ws.addEventListener("open", resolveOpen, { once: true });
    ws.addEventListener("error", rejectOpen, { once: true });
  });

  let nextId = 0;
  const cdp = (method, params = {}) =>
    new Promise((resolveCall, rejectCall) => {
      const id = ++nextId;
      const timer = setTimeout(() => {
        ws.removeEventListener("message", onMsg);
        rejectCall(new Error(`CDP timeout: ${method}`));
      }, CDP_TIMEOUT_MS);
      function onMsg(msg) {
        const reply = JSON.parse(msg.data);
        if (reply.id !== id) return;
        clearTimeout(timer);
        ws.removeEventListener("message", onMsg);
        if (reply.error) rejectCall(new Error(reply.error.message));
        else resolveCall(reply.result);
      }
      ws.addEventListener("message", onMsg);
      ws.send(JSON.stringify({ id, method, params }));
    });

  const pageErrors = [];
  ws.addEventListener("message", (msg) => {
    const evt = JSON.parse(msg.data);
    if (evt.method === "Runtime.exceptionThrown") {
      pageErrors.push(
        evt.params?.exceptionDetails?.exception?.description ||
          evt.params?.exceptionDetails?.text,
      );
    } else if (
      evt.method === "Runtime.consoleAPICalled" &&
      evt.params?.type === "error"
    ) {
      pageErrors.push(
        evt.params.args?.map((a) => a.value ?? a.description).join(" "),
      );
    }
  });

  await cdp("Page.enable");
  await cdp("Runtime.enable");
  await cdp("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 2,
    mobile: true,
  });

  const routes = [
    { path: "/login", file: "login-390.png", auth: false },
    { path: "/register", file: "register-390.png", auth: false },
    {
      path: "/dashboard",
      file: "dashboard-390.png",
      auth: true,
      ready: '[data-testid="welcome-banner"]',
    },
    {
      path: "/integrity",
      file: "integrity-390.png",
      auth: true,
      ready: '[data-testid="integrity-chains"]',
    },
    {
      path: "/exceptions",
      file: "exceptions-390.png",
      auth: true,
      ready: '[data-testid="exception-queue"]',
    },
    {
      path: "/guide",
      file: "guide-390.png",
      auth: true,
      ready: '[role="region"] article',
    },
    {
      path: "/guide/integrity",
      file: "guide-integrity-390.png",
      auth: true,
      ready: '[role="region"] article',
    },
    { path: "/contracts", file: "contracts-390.png", auth: true },
    { path: "/contracts/new", file: "contract-new-390.png", auth: true },
    { path: "/contracts/c-1", file: "contract-review-390.png", auth: true },
    {
      path: "/platform/contract-templates",
      file: "contract-templates-390.png",
      auth: true,
    },
    {
      path: "/contracts/c-1/digitize",
      file: "contract-digitize-390.png",
      auth: true,
    },
    { path: "/execution/contracts", file: "executions-390.png", auth: true },
    {
      path: "/execution/contracts/c-1",
      file: "execution-detail-390.png",
      auth: true,
    },
    {
      path: "/contracts/c-1/milestones/1/decision",
      file: "milestone-decision-390.png",
      auth: true,
      ready: '[data-testid="trace-details"]',
    },
    {
      path: "/submissions/m-1",
      file: "execution-evidence-390.png",
      auth: true,
    },
    {
      path: "/contracts/c-1/milestones/1/dispute",
      file: "execution-dispute-390.png",
      auth: true,
    },
    { path: "/tasks", file: "tasks-390.png", auth: true },
    { path: "/approvals", file: "approvals-390.png", auth: true },
    {
      path: "/approvals/c-1/1",
      file: "approval-milestone-390.png",
      auth: true,
      ready: "[data-testid='payment-instruction']",
    },
    {
      path: "/audit/overview",
      file: "audit-390.png",
      auth: true,
      auditor: true,
      ready: "[data-testid='audit-overview-recent']",
    },
    {
      path: "/audit/entries",
      file: "audit-csv-390.png",
      auth: true,
      auditor: true,
      ready: "[data-testid='audit-csv-download']:enabled",
    },
    { path: "/audit/dlq", file: "audit-dlq-390.png", auth: true, admin: true },
    {
      path: "/audit/notifications",
      file: "audit-notifications-390.png",
      auth: true,
      auditor: true,
      ready: "[data-testid='audit-inbox']",
    },
    {
      path: "/decisions/evaluations",
      file: "decisions-evaluations-390.png",
      auth: true,
      ready: "[data-testid='backend-list-notice']",
    },
    {
      path: "/decisions/rule-sets",
      file: "decisions-rule-sets-390.png",
      auth: true,
      ready: "[data-testid='rule-sets-table']",
    },
    { path: "/account", file: "account-390.png", auth: true },
  ];

  // Seed localStorage once before authenticated routes; mark onboarding done so real screens show.
  await cdp("Page.navigate", { url: `${baseUrl}/login` });
  await wait(800);
  await cdp("Runtime.evaluate", {
    expression: `
      localStorage.setItem("scw.onboarding", "done");
    `,
  });

  const report = [];
  const routesToCheck = selectedPaths.size
    ? routes.filter(({ path }) => selectedPaths.has(path))
    : routes;
  if (!routesToCheck.length)
    throw new Error("MOBILE_ROUTES did not match a route");
  for (const route of routesToCheck) {
    const token = route.auditor
      ? "mock-auditor"
      : route.admin
        ? "mock-system-admin"
        : "mock-token";
    await cdp("Runtime.evaluate", {
      expression: route.auth
        ? `
          localStorage.setItem("scw.onboarding", "done");
          localStorage.setItem("scw.session.userId", ${JSON.stringify(usersByToken[token].id)});
          localStorage.setItem("scw.accessToken", ${JSON.stringify(token)});
        `
        : `
          localStorage.setItem("scw.onboarding", "done");
          localStorage.removeItem("scw.session.userId");
          localStorage.removeItem("scw.accessToken");
        `,
    });
    await cdp("Page.navigate", { url: `${baseUrl}${route.path}` });
    await wait(1200);
    if (route.ready) {
      await until(async () => {
        const result = await cdp("Runtime.evaluate", {
          returnByValue: true,
          expression: `!!document.querySelector(${JSON.stringify(route.ready)})`,
        });
        return result.result.value;
      }, `${route.path} did not render ${route.ready}`);
    }

    const evalRes = await cdp("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => {
        const doc = document.documentElement;
        const buttons = [...document.querySelectorAll("button, a[role='button']")].filter((b) => {
          if (b.closest(".ant-input-affix-wrapper")) return false;
          const r = b.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        });
        const tinyButtons = buttons
          .map((b) => {
            const r = b.getBoundingClientRect();
            return { text: (b.innerText || b.getAttribute("aria-label") || "").trim().slice(0, 30), w: Math.round(r.width), h: Math.round(r.height) };
          })
          .filter((b) => b.h < 32 && b.w < 32);
        const sider = document.querySelector(".ant-layout-sider");
        const siderHidden = !sider || getComputedStyle(sider).display === "none";
        const errorBoundary = document.body.innerText.includes("Unable to display this page");
        return {
          path: location.pathname,
          clientWidth: doc.clientWidth,
          scrollWidth: doc.scrollWidth,
          overflowPx: doc.scrollWidth - doc.clientWidth,
          buttonCount: buttons.length,
          tinyButtons,
          siderHidden,
          errorBoundary,
        };
      })()`,
    });
    const metrics = evalRes.result.value;
    report.push(metrics);

    const shot = await cdp("Page.captureScreenshot", { format: "png" });
    await writeFile(
      join(OUT_DIR, route.file),
      Buffer.from(shot.data, "base64"),
    );
  }

  if (pageErrors.length > 0) {
    console.error("Page console/runtime errors:", pageErrors.slice(0, 10));
  }
  console.log(JSON.stringify(report, null, 2));
  const broken = report.filter((r) => r.overflowPx > 0 || r.errorBoundary);
  if (broken.length > 0) {
    console.error("Layout/render failure at 390px:", broken);
    process.exitCode = 1;
  }
} finally {
  ws?.close();
  chrome.kill();
  server.close();
  await wait(250);
  await rm(profile, { recursive: true, force: true }).catch(() => {});
}

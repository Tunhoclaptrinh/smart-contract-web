/**
 * Serve the built web app with HTTP fixtures for repeatable screenshot scenarios.
 * Run from the repository root after pnpm build. This is not a backend E2E.
 * Fixture data stays outside application imports and production bundles.
 */
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { extname, join, resolve } from "node:path";
import { setTimeout as wait } from "node:timers/promises";

import {
  contractFile,
  fixtureDocumentImage,
  fixtureDocumentPdf,
  fixturePaymentOrder,
} from "./dependency-fixtures.mjs";

const ROOT = process.cwd();
const DIST_DIR = resolve(ROOT, "dist");
const CDP_TIMEOUT_MS = 45_000;
const OUT_DIR = resolve(
  ROOT,
  process.env.MOBILE_SCREENSHOT_DIR || "docs/bao-cao/anh-giao-dien",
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
    "contracts:draft-write",
    "contracts:digitize",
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

const EXECUTION = {
  id: "c-1",
  code: "B010-2026-0001",
  title: "Cung cấp hệ thống máy chủ",
  valueVnd: "1250500000",
  buyer: { name: "Nova An Business JSC" },
  supplier: { name: "Công ty TNHH Hạ tầng Số" },
  lifecycle: "ACTIVE",
  binding: {
    ruleSetId: "R_GOODS_STD",
    ruleSetVersion: "1.0.0",
    documentSha256: "ab".repeat(32),
    sealedAt: "2026-12-01T01:00:00Z",
  },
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
  state: "ACTIVE",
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

// Optional handwritten decision fixtures are exclusively for visual checks, never a backend E2E.
const dependencies = process.env.TV4_DEPENDENCY_FIXTURES === "1";
const decisionLive = dependencies || process.env.DECISION_LIVE === "1";
const decision = JSON.parse(
  await readFile(
    resolve(ROOT, "src/features/milestones/test/decision-fixture.json"),
    "utf8",
  ),
);
if (decisionLive) {
  FIXTURE_USER.permissions.push("engine:read");
  decision.reproducibility.ruleSet.id = "R_GOODS_STD";
  decision.ruleId = "R_GOODS_STD:DELIVERY:B70";
  decision.trace.rules[0].ruleId = decision.ruleId;
  decision.facts.conditionsMet = ["EVENT:DELIVERY", "NO_OPEN_DISPUTE"];
  decision.facts.evidence = ["e-1"];
  decision.milestoneId = "m-1";
  decision.contractId = "c-1";
  decision.amounts = {
    plannedVnd: "1250500001",
    payableVnd: "1250500001",
    penaltyVnd: "0",
  };
  decision.trace.variables.planned_payment_vnd_mn = "1250500001";
  EXECUTION.valueVnd = "1250500001";
  MILESTONE.plannedVnd = "1250500001";
}
if (dependencies) {
  Object.assign(FIXTURE_USER, {
    id: "u-tv4-mock",
    email: "finance-mock@tv4.test",
    displayName: "Tài khoản mock TV4",
    role: "FINANCE_APPROVER",
    title: "Phê duyệt tài chính (mock)",
  });
  FIXTURE_USER.permissions.push("payments:transfer");
  EXECUTION.title += " (dữ liệu mock)";
  MILESTONE.status = "PAYMENT_REQUESTED";
  MILESTONE.pending = [
    { ...MILESTONE.pending[0], state: "DONE" },
    {
      key: "PAYMENT",
      kind: "PAYMENT",
      state: "BLOCKING",
      side: "BUYER",
      subject: null,
    },
  ];
}
const paymentOrder = fixturePaymentOrder(decision);

const decisionRules = [
  {
    ...decision.reproducibility.ruleSet,
    status: "PUBLISHED",
    createdAt: decision.evaluatedAt,
    publishedAt: decision.evaluatedAt,
    scopes: {
      DELIVERY: {
        milestoneType: "DELIVERY",
        rules: [
          {
            rule_id: decision.ruleId,
            priority: "70",
            condition_expression: "all_required_conditions_met == TRUE",
            decision: decision.decision,
            reason_code: decision.reasonCode,
            penalty_amount_formula: "0",
            payable_amount_formula: "planned_payment_vnd_mn",
            release_rule_code: "DELIVERY",
            active: "TRUE",
          },
        ],
      },
    },
  },
];

function apiStub(urlPath) {
  const path = urlPath.replace(/^\/api\/v1/, "").split("?")[0];
  if (dependencies && path === "/contract-files/c-1/view")
    return { success: true, data: contractFile };
  if (dependencies && path === "/payment-orders/mock-payment-001")
    return { success: true, data: paymentOrder };
  if (dependencies && path === "/payment-orders") {
    const milestoneId = new URL(urlPath, "http://127.0.0.1").searchParams.get(
      "milestoneId",
    );
    const items =
      !milestoneId || milestoneId === paymentOrder.milestoneId
        ? [paymentOrder]
        : [];
    return {
      success: true,
      data: { items, total: items.length, page: 1, limit: 20, totalPages: 1 },
    };
  }
  if (decisionLive && path === "/decisions/m-1")
    return { success: true, data: decision };
  if (decisionLive && path === "/decisions/m-1/trace")
    return { success: true, data: decision.trace };
  if (decisionLive && path === "/rule-sets")
    return { success: true, data: decisionRules };
  if (path === "/auth/me") return { success: true, data: FIXTURE_USER };
  if (path === "/permissions/effective")
    return {
      success: true,
      data: {
        version: 1,
        roles: [FIXTURE_USER.role],
        maxScope: { [FIXTURE_USER.role]: "all" },
        modules: [
          {
            key: "mobile",
            permissions: FIXTURE_USER.permissions.map((key) => ({
              key,
              grants: { [FIXTURE_USER.role]: "all" },
            })),
          },
        ],
      },
    };
  if (path === "/auth/demo-login")
    return {
      success: true,
      data: { accessToken: "visual-fixture", user: FIXTURE_USER },
    };
  if (path === "/auth/providers")
    return { success: true, data: { providers: ["github", "google"] } };
  if (dependencies && path === "/auth/demo-accounts")
    return {
      success: true,
      data: {
        enabled: true,
        accounts: [
          {
            ...FIXTURE_USER,
            organization: FIXTURE_USER.roleChipOrganization,
            contracts: [EXECUTION.code],
          },
        ],
        organizations: [],
      },
    };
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
            lifecycle: "ACTIVE",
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
  if (path === "/executions/c-1")
    return {
      success: true,
      data: { contract: EXECUTION, milestones: [MILESTONE] },
    };
  if (path === "/milestones/m-1/history")
    return {
      success: true,
      data: [
        {
          id: "h-1",
          kind: "EVIDENCE",
          at: "2026-12-01T01:00:00Z",
          note: "Proof recorded",
        },
      ],
    };
  if (path === "/milestones/m-1") return { success: true, data: MILESTONE };
  if (path === "/milestones/m-1/evidence")
    return {
      success: true,
      data: [
        {
          id: "e-1",
          eventType: "DELIVERY",
          fileName: "Proof.pdf",
          sha256: "cd".repeat(32),
          submittedAt: "2026-12-01T01:00:00Z",
          verificationStatus: "UNVERIFIED",
        },
      ],
    };
  if (
    path === "/milestones/m-1/evidence" ||
    path === "/milestones/m-1/disputes"
  )
    return { success: true, data: [] };

  if (path === "/audit/overview")
    return {
      success: true,
      data: { unreadNotifications: 2, auditEntries: 12, deadLetters: 0 },
    };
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
      data: { items: [], total: 0, page: 1, limit: 20, totalPages: 0 },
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
    const apiPath = reqUrl.split("?")[0];
    if (
      dependencies &&
      !["GET", "HEAD"].includes(req.method) &&
      ![
        "/api/v1/auth/demo-login",
        "/api/v1/auth/logout",
        "/api/v1/auth/refresh",
      ].includes(apiPath)
    ) {
      res.writeHead(405, { "Content-Type": "application/problem+json" });
      res.end(
        JSON.stringify({
          status: 405,
          code: "FIXTURE_READ_ONLY",
          title: "Read-only mock data",
        }),
      );
      return;
    }
    if (
      dependencies &&
      apiPath === "/api/v1/contract-files/c-1/mock-contract/download"
    ) {
      res.writeHead(200, {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'attachment; filename="TV3-hop-dong-mau.pdf"',
      });
      res.end(fixtureDocumentPdf());
      return;
    }
    if (
      dependencies &&
      apiPath === "/api/v1/contract-files/c-1/mock-contract/pages/1/image"
    ) {
      res.writeHead(200, { "Content-Type": "image/svg+xml; charset=utf-8" });
      res.end(fixtureDocumentImage());
      return;
    }
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(apiStub(reqUrl)));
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

await new Promise((done) =>
  server.listen(Number(process.env.VISUAL_PORT || 5182), "127.0.0.1", done),
);
console.log(
  "Visual fixtures ready (not a backend E2E): " + server.address().port,
);

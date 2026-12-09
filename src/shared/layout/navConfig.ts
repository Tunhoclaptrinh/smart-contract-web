import type { ComponentType } from "react";
import { matchPath } from "react-router-dom";
import {
  AuditOutlined,
  CheckSquareOutlined,
  CloudUploadOutlined,
  DollarOutlined,
  EditOutlined,
  FileTextOutlined,
  SafetyCertificateOutlined,
  HomeOutlined,
  ReadOutlined,
  SettingOutlined,
} from "@ant-design/icons";
import type { Role } from "../api/types";

/**
 * Sidebar areas. The base has the home page and the platform administration; each business area
 * adds its key here, its item to `byRole` and its route permission to `ROUTE_PERMISSIONS` when it
 * is moved in.
 */
export type NavKey =
  | "home"
  | "platform"
  | "contracts"
  | "upload"
  | "verify"
  | "signing"
  | "audit"
  | "executionTasks"
  | "approvals"
  | "decisions"
  | "guide";

export interface NavChild {
  /** Route path; also the menu key so the open route is highlighted. */
  to: string;
  labelKey: string;
  ns?: "common" | "platform";
}

export interface NavItem {
  key: NavKey;
  to: string;
  icon: ComponentType;
  /** Translation key; `ns` defaults to `common`. */
  labelKey: string;
  ns?: "common" | "platform";
  /** Shows the pending-task count; the header bell opens this inbox. */
  badge?: boolean;
  /** Rendered as an always-open submenu so its permitted destinations remain visible. */
  children?: NavChild[];
}

/** A business area of the sidebar, shown under its own heading. */
export interface NavSection {
  /** Translation key inside `common`. */
  labelKey: string;
  items: NavItem[];
}

/** Generic resources of Administration, served by the API's resource CRUD. */
export const PLATFORM_RESOURCES = [
  "organizations",
  "users",
  "settings",
  "audit",
] as const;

const home: NavItem = {
  key: "home",
  to: "/dashboard",
  icon: HomeOutlined,
  labelKey: "dashboard:title",
};
const guide: NavItem = {
  key: "guide",
  to: "/guide",
  icon: ReadOutlined,
  labelKey: "nav.guide",
};
const platform: NavItem = {
  key: "platform",
  to: "/platform/organizations",
  icon: SettingOutlined,
  labelKey: "title",
  ns: "platform",
  children: [
    {
      to: "/platform/organization-profile",
      labelKey: "organizationProfile.title",
      ns: "platform",
    },
    ...PLATFORM_RESOURCES.map((name) => ({
      to: `/platform/${name}`,
      labelKey: `resources.${name}`,
      ns: "platform" as const,
    })),
    // Contract templates are the contract service's (TV2), not a generic resource.
    {
      to: "/platform/contract-templates",
      labelKey: "resources.contract-templates",
      ns: "platform",
    },
    {
      to: "/platform/contract-types",
      labelKey: "resources.contract-types",
      ns: "platform",
    },
    {
      to: "/platform/approval-tiers",
      labelKey: "resources.approval-tiers",
      ns: "platform",
    },
    {
      to: "/platform/term-standards",
      labelKey: "resources.term-standards",
      ns: "platform",
    },
    {
      to: "/platform/permissions",
      labelKey: "permissions.title",
      ns: "platform",
    },
  ],
};

/** Contract drafting and review (TV2, contract service). */
const contracts: NavItem = {
  key: "contracts",
  to: "/contracts",
  icon: FileTextOutlined,
  labelKey: "nav.contracts",
};

/** Starts a new contract (TV2), as CodeCash's "Upload contract"; shown to who may draft. */
const upload: NavItem = {
  key: "upload",
  to: "/contracts/new",
  icon: CloudUploadOutlined,
  labelKey: "nav.upload",
};

function auditNav(role: Role): NavItem {
  const child = (to: string, key: string): NavChild => ({
    to: "/audit/" + to,
    labelKey: "audit:tv6." + key,
  });
  const children = [
    child("overview", "overview"),
    child("notifications", "notifications"),
  ];
  if (role === "AUDITOR" || role === "ADMIN_AUDITOR")
    children.push(child("entries", "entries"));
  if (role === "AUDITOR")
    children.push({ to: "/integrity", labelKey: "audit:tv6.integrity" });
  children.push({ to: "/exceptions", labelKey: "audit:exceptions.title" });
  if (role === "SYSTEM_ADMIN") children.push(child("dlq", "dlq"));
  return {
    key: "audit",
    to: "/audit/overview",
    labelKey: "audit:tv6.group",
    icon: AuditOutlined,
    children,
  };
}

const executionTasks: NavItem = {
  key: "executionTasks",
  to: "/tasks",
  icon: CheckSquareOutlined,
  labelKey: "nav.tasks",
  badge: true,
};
const verify: NavItem = {
  key: "verify",
  to: "/verify",
  icon: SafetyCertificateOutlined,
  labelKey: "nav.verify",
};
const signing: NavItem = {
  key: "signing",
  to: "/signing",
  icon: EditOutlined,
  labelKey: "signing:nav.signing",
};

/** Payment approval and payment orders (TV5, payment service). */
const approvals: NavItem = {
  key: "approvals",
  to: "/approvals",
  icon: DollarOutlined,
  labelKey: "approvals:nav",
};

/** Decision evaluations and rule sets (TV5, decision service). */
const decisions: NavItem = {
  key: "decisions",
  to: "/decisions/evaluations",
  icon: AuditOutlined,
  labelKey: "nav.decisions",
  children: [
    {
      to: "/decisions/evaluations",
      labelKey: "nav.decisionEvaluations",
    },
    {
      to: "/decisions/rule-sets",
      labelKey: "nav.decisionRuleSets",
    },
  ],
};

const base: NavSection[] = [
  {
    labelKey: "nav.groups.workflow",
    items: [
      home,
      contracts,
      upload,
      signing,
      verify,
      executionTasks,
      approvals,
      decisions,
    ],
  },
  { labelKey: "nav.groups.data", items: [platform, guide] },
];

/** Every role sees the same base areas; its permissions decide which of them open. */
export const navByRole = Object.fromEntries(
  (
    [
      "CONTRACT_OWNER",
      "FINANCE_APPROVER",
      "SECONDARY_APPROVER",
      "LEGAL_REVIEWER",
      "ADMIN_AUDITOR",
      "SYSTEM_ADMIN",
      "AUDITOR",
      "SUPPLIER",
      "ORG_ADMIN",
    ] satisfies Role[]
  ).map((role) => [
    role,
    // The audit screens sit with the data and administration, as on main.
    base.map((section) =>
      section.labelKey === "nav.groups.data"
        ? { ...section, items: [...section.items, auditNav(role)] }
        : section,
    ),
  ]),
) as Record<Role, NavSection[]>;

/**
 * The permission each screen needs, read from the effective permission matrix.
 * Null explicitly marks authenticated-only pages; the API still checks every call.
 */
export const ROUTE_PERMISSIONS: [path: string, permission: string | null][] = [
  ["/tasks", "tasks:read"],
  ["/approvals/:contractId/:milestoneNo", "approvals:read"],
  ["/approvals", "payments:transfer"],
  ["/decisions/evaluations/:evaluationId", "engine:read"],
  ["/decisions/evaluations", "engine:read"],
  ["/decisions/rule-sets", "engine:read"],
  ["/activity-log", "audit-entries:read"],
  ["/platform/organization-profile", "organizations:read"],
  ["/platform/permissions", "administration:update"],
  ["/audit/overview", "audit-entries:read"],
  ["/audit/entries", "audit-entries:read"],
  ["/audit/integrity", "audit-entries:verify"],
  ["/integrity", "audit-entries:verify"],
  ["/exceptions", "exceptions:read"],
  ["/audit/dlq", "dlq:manage"],
  ["/audit/notifications", null],
  ["/execution/contracts/:contractId", "contracts:read"],
  ["/execution/contracts", "contracts:read"],
  ["/submissions/:contractId/:no", "contracts:read"],
  ["/submissions/:milestoneId", "contracts:read"],
  ["/submissions", "contracts:read"],
  // The company's contract settings are its administrators' (ORG_ADMIN, and the platform's own):
  // drafters read templates, types and standard terms only while drafting, as in Ironclad or Coupa.
  ["/platform/contract-templates", "contract-templates:update"],
  ["/platform/contract-types", "contract-templates:update"],
  ["/platform/approval-tiers", "contract-templates:update"],
  ["/platform/term-standards", "contract-templates:update"],
  ["/verify/:contractId", "signing:verify"],
  ["/verify", "signing:verify"],
  ["/signing/new", "signing:sign"],
  ["/signing", "signing:verify"],
  ["/device", "signing:sign"],
  ["/device/confirm/:sessionId/:stepNo/:transactionId", "signing:sign"],
  ["/contracts/new", "contracts:draft-write"],
  ["/contracts/:contractId/sign-positions", "contracts:signature-slots"],
  ["/contracts/:contractId/signing/:stepNo", "signing:sign"],
  ["/contracts/:contractId/signing", "signing:verify"],
  ["/contracts/:contractId/milestones/:no/dispute", "disputes:read"],
  ["/contracts/:contractId/milestones/:milestoneNo/decision", "contracts:read"],
  ["/contracts/:id/digitize", "contracts:digitize"],
  ["/contracts/:id", "contracts:read"],
  ["/contracts", "contracts:read"],
  ["/account/invite", "users:create"],
  ...PLATFORM_RESOURCES.map((name): [string, string] => [
    `/platform/${name}`,
    `${name}:read`,
  ]),
  ["/platform/:resource?", null],
  ["/account/password", null],
  ["/account", null],
  ["/dashboard", null],
  ["/home", null],
  ["/guide/:topic?", null],
  ["/", null],
  ["*", null],
];

/** Whether the signed-in user may open a screen: the first (most specific) matching entry decides. */
export function routeAllowed(path: string, permissions: readonly string[]) {
  const entry = ROUTE_PERMISSIONS.find(([prefix]) =>
    matchPath({ path: prefix, end: false }, path),
  );
  return !entry || entry[1] === null || permissions.includes(entry[1]);
}

/** Collect every registered screen; role-specific registration must not override live grants. */
function navigationCatalog(role: Role): NavSection[] {
  const sections = new Map<string, NavSection>();
  for (const section of [navByRole[role], ...Object.values(navByRole)].flat()) {
    let target = sections.get(section.labelKey);
    if (!target) {
      target = { ...section, items: [] };
      sections.set(section.labelKey, target);
    }
    for (const item of section.items) {
      const existing = target.items.find((entry) => entry.key === item.key);
      if (!existing)
        target.items.push({ ...item, children: item.children?.slice() });
      else if (item.children)
        existing.children = [
          ...new Map(
            [...(existing.children ?? []), ...item.children].map((child) => [
              child.to,
              child,
            ]),
          ).values(),
        ];
    }
  }
  return [...sections.values()];
}

/** Only the matrix grants decide which registered screens appear in the sidebar. */
export function navFor(role: Role, permissions: readonly string[]) {
  const open = (to: string) => routeAllowed(to, permissions);
  return navigationCatalog(role)
    .map((section) => ({
      ...section,
      items: section.items.flatMap((item) => {
        if (!item.children) return open(item.to) ? [item] : [];
        const children = item.children.filter((child) => open(child.to));
        // Only the platform operator administers "the system": everyone else sees their company's area.
        const named =
          item.key === "platform" && role !== "SYSTEM_ADMIN"
            ? { ...item, labelKey: "titleCompany" }
            : item;
        return children.length ? [{ ...named, children }] : [];
      }),
    }))
    .filter((section) => section.items.length > 0);
}

/** Workflow roles start at the dashboard. Administrators start at user management. */
export const homeByRole: Record<Role, string> = {
  CONTRACT_OWNER: "/home",
  LEGAL_REVIEWER: "/home",
  FINANCE_APPROVER: "/home",
  SECONDARY_APPROVER: "/home",
  ADMIN_AUDITOR: "/home",
  SYSTEM_ADMIN: "/platform/users",
  AUDITOR: "/home",
  SUPPLIER: "/home",
  ORG_ADMIN: "/platform/users",
};

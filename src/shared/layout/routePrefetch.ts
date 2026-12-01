const modules = import.meta.glob([
  "/src/shared/pages/HomePage.tsx",
  "/src/shared/auth/AccountPage.tsx",
  "/src/shared/auth/ChangePasswordPage.tsx",
  "/src/shared/auth/InviteMemberPage.tsx",
  "/src/features/**/*Page.tsx",
  "!/src/features/**/*.test.*",
]);

const pathToModule: Record<string, string> = {
  "/home": "/src/shared/pages/HomePage.tsx",
  "/account": "/src/shared/auth/AccountPage.tsx",
  "/account/password": "/src/shared/auth/ChangePasswordPage.tsx",
  "/account/invite": "/src/shared/auth/InviteMemberPage.tsx",
  "/platform/permissions": "/src/features/platform/PermissionMatrixPage.tsx",
  "/platform/organizations": "/src/features/platform/ResourcePage.tsx",
  "/platform/users": "/src/features/platform/ResourcePage.tsx",
  "/platform/settings": "/src/features/platform/ResourcePage.tsx",
  "/platform/audit": "/src/features/platform/ResourcePage.tsx",
  "/contracts": "/src/features/contracts/pages/ContractListPage.tsx",
  "/contracts/new": "/src/features/contracts/pages/ContractDraftPage.tsx",
  "/execution/contracts": "/src/features/milestones/pages/ExecutionsPage.tsx",
  "/tasks": "/src/features/milestones/pages/TaskInboxPage.tsx",
  "/audit/overview": "/src/features/audit/DashboardPage.tsx",
  "/audit/entries": "/src/features/audit/ActivityLogPage.tsx",
  "/audit/integrity": "/src/features/audit/IntegrityPage.tsx",
  "/audit/dlq": "/src/features/audit/DlqPage.tsx",
  "/audit/notifications": "/src/features/audit/NotificationsPage.tsx",
};

const prefetched = new Set<string>();

/** Warm up a lazy route chunk at most once when the user hovers or focuses a navigation item. */
export function prefetchRoute(path: string): void {
  if (prefetched.has(path)) return;
  const modulePath = pathToModule[path];
  if (!modulePath) return;
  const load = modules[modulePath];
  if (!load) return;
  prefetched.add(path);
  void load();
}

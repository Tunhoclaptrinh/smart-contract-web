import { createBrowserRouter, Navigate } from "react-router-dom";
import { HomeRedirect, RequireAuth } from "@/shared/auth/RequireAuth";
import RouteErrorPage from "@/shared/pages/RouteErrorPage";

/**
 * Route table. Every page is a lazy default export so a feature only owns its own folder.
 *
 * Signed-in pages render inside `AppLayout`, which stays mounted across navigation; the inner
 * pathless route catches page errors so the sidebar and header remain usable.
 */
export const router = createBrowserRouter([
  {
    path: "/login",
    lazy: async () => {
      const { default: LoginPage } = await import("@/shared/auth/LoginPage");
      return {
        Component: () => (
          <LoginPage
            preferReturnTo={(path) => path.startsWith("/device/confirm/")}
          />
        ),
      };
    },
    HydrateFallback: () => null,
    errorElement: <RouteErrorPage />,
  },
  {
    path: "/register",
    lazy: () => import("@/shared/auth/RegisterPage").then(asRoute),
    errorElement: <RouteErrorPage />,
  },
  // Signed-out account pages: OAuth callback, forgotten password, reset link, invitation link.
  ...(
    [
      ["/auth/callback", () => import("@/shared/auth/OAuthCallbackPage")],
      ["/forgot-password", () => import("@/shared/auth/ForgotPasswordPage")],
      ["/reset-password", () => import("@/shared/auth/ResetPasswordPage")],
      [
        "/accept-invitation",
        () => import("@/shared/auth/AcceptInvitationPage"),
      ],
      [
        "/public/verify",
        () => import("@/features/signing/pages/PublicVerifyPage"),
      ],
    ] as const
  ).map(([path, load]) => ({
    path,
    lazy: () => load().then(asRoute),
    errorElement: <RouteErrorPage />,
  })),
  {
    element: <RequireAuth />,
    errorElement: <RouteErrorPage />,
    HydrateFallback: () => null,
    children: [
      {
        path: "/device/confirm/:sessionId/:stepNo/:transactionId",
        lazy: () =>
          import("@/features/signing/pages/ContractDevicePage").then(asRoute),
      },
      {
        path: "/device",
        lazy: () => import("@/features/signing/pages/DevicePage").then(asRoute),
      },
      {
        lazy: async () => {
          const [{ AppLayout }, { notificationPresentation }] =
            await Promise.all([
              import("@/shared/layout/AppLayout"),
              import("@/features/audit/notification-target"),
            ]);
          return {
            Component: () => (
              <AppLayout notificationPresentation={notificationPresentation} />
            ),
          };
        },
        children: [{ errorElement: <RouteErrorPage />, children: pages() }],
      },
    ],
  },
]);

function pages() {
  return [
    {
      path: "/signing",
      lazy: () =>
        import("@/features/signing/pages/SigningHomePage").then(asRoute),
    },
    {
      path: "/signing/new",
      lazy: () =>
        import("@/features/signing/pages/CreateSigningSessionPage").then(
          asRoute,
        ),
    },
    { path: "/", element: <HomeRedirect /> },
    { path: "/home", element: <Navigate to="/dashboard" replace /> },
    {
      path: "/dashboard",
      lazy: () =>
        import("@/features/dashboard/pages/DashboardPage").then(asRoute),
    },
    {
      path: "/integrity",
      lazy: () => import("@/features/audit/pages/IntegrityPage").then(asRoute),
    },
    { path: "/audit/integrity", element: <Navigate to="/integrity" replace /> },
    {
      path: "/exceptions",
      lazy: () =>
        import("@/features/audit/pages/ExceptionQueuePage").then(asRoute),
    },
    {
      path: "/guide/:topic?",
      lazy: () => import("@/features/guide/GuidePage").then(asRoute),
    },
    ...(
      [
        ["/audit/overview", () => import("@/features/audit/DashboardPage")],
        ["/audit/entries", () => import("@/features/audit/ActivityLogPage")],
        ["/audit/dlq", () => import("@/features/audit/DlqPage")],
        [
          "/audit/notifications",
          () => import("@/features/audit/NotificationsPage"),
        ],
      ] as const
    ).map(([path, load]) => ({ path, lazy: () => load().then(asRoute) })),
    {
      path: "/execution/contracts",
      lazy: () =>
        import("@/features/milestones/pages/ExecutionsPage").then(asRoute),
    },
    {
      path: "/execution/contracts/:contractId",
      lazy: () =>
        import("@/features/milestones/pages/ContractDetailPage").then(asRoute),
    },
    {
      path: "/tasks",
      lazy: () =>
        import("@/features/milestones/pages/TaskInboxPage").then(asRoute),
    },
    {
      path: "/submissions/:milestoneId",
      lazy: () =>
        import("@/features/milestones/pages/MilestoneActionPage").then(asRoute),
    },
    // Payment approval (TV5, payment service): the organization's payment orders, or one milestone's.
    {
      path: "/approvals",
      lazy: () =>
        import("@/features/milestones/pages/PaymentApprovalPage").then(asRoute),
    },
    {
      path: "/approvals/:contractId/:milestoneNo",
      lazy: () =>
        import("@/features/milestones/pages/PaymentApprovalPage").then(asRoute),
    },
    {
      path: "/submissions/:contractId/:no",
      lazy: () =>
        import("@/features/milestones/pages/EvidenceSubmissionPage").then(
          asRoute,
        ),
    },
    {
      path: "/contracts/:contractId/milestones/:no/dispute",
      lazy: () => import("@/features/disputes/pages/DisputePage").then(asRoute),
    },
    {
      path: "/contracts/:contractId/milestones/:milestoneNo/decision",
      lazy: () =>
        import("@/features/milestones/pages/MilestoneDecisionPage").then(
          asRoute,
        ),
    },
    // Decision evaluations & rule sets (TV5, decision service).
    {
      path: "/decisions/evaluations",
      lazy: () =>
        import("@/features/milestones/pages/DecisionEvaluationsPage").then(
          asRoute,
        ),
    },
    {
      path: "/decisions/evaluations/:evaluationId",
      lazy: () =>
        import("@/features/milestones/pages/DecisionEvaluationsPage").then(
          asRoute,
        ),
    },
    {
      path: "/decisions/rule-sets",
      lazy: () =>
        import("@/features/milestones/pages/RuleSetsPage").then(asRoute),
    },
    {
      path: "/platform/organization-profile",
      lazy: () =>
        import("@/features/platform/OrganizationProfilePage").then(asRoute),
    },
    // Platform base: the generic CRUD screen for every resource and the permission matrix.
    // Business screens are added here, one lazy route each, as they are moved in.
    {
      path: "/platform/permissions",
      lazy: () =>
        import("@/features/platform/PermissionMatrixPage").then(asRoute),
    },
    // Contract templates (TV2, contract service), before the generic administration pages.
    {
      path: "/platform/contract-templates",
      lazy: () =>
        import("@/features/contracts/pages/ContractTemplatesPage").then(
          asRoute,
        ),
    },
    // Contract types with their milestone templates (TV2, contract service): managed as data.
    {
      path: "/platform/contract-types",
      lazy: () =>
        import("@/features/contracts/pages/ContractTypesPage").then(asRoute),
    },
    // Approval tiers by contract value (TV2, contract service): which policies each value may use.
    {
      path: "/platform/approval-tiers",
      lazy: () =>
        import("@/features/contracts/pages/ApprovalTiersPage").then(asRoute),
    },
    {
      path: "/platform/term-standards",
      lazy: () =>
        import("@/features/contracts/pages/TermStandardsPage").then(asRoute),
    },
    {
      path: "/platform/:resource?",
      lazy: () => import("@/features/platform/ResourcePage").then(asRoute),
    },
    // Contracts (TV2, contract service): the list, drafting and the review.
    {
      path: "/contracts",
      lazy: () =>
        import("@/features/contracts/pages/ContractListPage").then(asRoute),
    },
    {
      path: "/contracts/new",
      lazy: () =>
        import("@/features/contracts/pages/ContractDraftPage").then(asRoute),
    },
    {
      path: "/contracts/:id",
      lazy: () =>
        import("@/features/contracts/pages/ContractReviewPage").then(asRoute),
    },
    {
      path: "/contracts/:id/digitize",
      lazy: () =>
        import("@/features/contracts/pages/DigitizeReviewPage").then(asRoute),
    },
    {
      path: "/contracts/:contractId/sign-positions",
      lazy: () =>
        import("@/features/signing/pages/SignaturePositionsPage").then(asRoute),
    },
    {
      path: "/contracts/:contractId/signing",
      lazy: () =>
        import("@/features/signing/pages/SigningFlowPage").then(asRoute),
    },
    {
      path: "/contracts/:contractId/signing/:stepNo",
      lazy: () =>
        import("@/features/signing/pages/SigningMethodPage").then(asRoute),
    },
    {
      path: "/verify",
      lazy: () =>
        import("@/features/signing/pages/SignatureVerificationPage").then(
          asRoute,
        ),
    },
    {
      path: "/verify/:contractId",
      lazy: () =>
        import("@/features/signing/pages/SignatureVerificationPage").then(
          asRoute,
        ),
    },
    {
      path: "/account",
      lazy: () => import("@/shared/auth/AccountPage").then(asRoute),
    },
    {
      path: "/account/password",
      lazy: () => import("@/shared/auth/ChangePasswordPage").then(asRoute),
    },
    {
      path: "/account/invite",
      lazy: () => import("@/shared/auth/InviteMemberPage").then(asRoute),
    },
    {
      path: "*",
      lazy: () => import("@/shared/pages/NotFoundPage").then(asRoute),
    },
  ];
}

function asRoute(module: { default: React.ComponentType }) {
  return { Component: module.default };
}

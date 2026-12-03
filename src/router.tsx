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
    path: "/public/verify",
    lazy: () =>
      import("@/features/signing/pages/PublicVerificationPage").then(asRoute),
    errorElement: <RouteErrorPage />,
  },
  {
    path: "/login",
    lazy: () => import("@/shared/auth/LoginPage").then(asRoute),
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
        path: "/device",
        lazy: () => import("@/features/signing/pages/DevicePage").then(asRoute),
        errorElement: <RouteErrorPage />,
      },
      {
        lazy: () =>
          import("@/shared/layout/AppLayout").then((module) => ({
            Component: module.AppLayout,
          })),
        children: [{ errorElement: <RouteErrorPage />, children: pages() }],
      },
    ],
  },
]);

function pages() {
  return [
    {
      path: "/signing/new",
      lazy: () =>
        import("@/features/signing/pages/CreateSigningSessionPage").then(
          asRoute,
        ),
    },
    ...(
      [
        ["/signing", () => import("@/features/signing/pages/SigningHomePage")],
        [
          "/contracts/:contractId/sign-positions",
          () => import("@/features/signing/pages/SignaturePositionsPage"),
        ],
        [
          "/contracts/:contractId/signing",
          () => import("@/features/signing/pages/SigningFlowPage"),
        ],
        [
          "/contracts/:contractId/signing/:stepNo",
          () => import("@/features/signing/pages/SigningMethodPage"),
        ],
        [
          "/verify/:contractId?",
          () => import("@/features/signing/pages/SignatureVerificationPage"),
        ],
      ] as const
    ).map(([path, load]) => ({ path, lazy: () => load().then(asRoute) })),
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
    // Platform base: the generic CRUD screen for every resource and the permission matrix.
    // Business screens are added here, one lazy route each, as they are moved in.
    {
      path: "/platform/permissions",
      lazy: () =>
        import("@/features/platform/PermissionMatrixPage").then(asRoute),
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

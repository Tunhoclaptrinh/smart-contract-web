import "../registerLocales";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App } from "antd";
import {
  AuditOutlined,
  EditOutlined,
  HighlightOutlined,
  HistoryOutlined,
  OrderedListOutlined,
  ScheduleOutlined,
} from "@ant-design/icons";
import { usePermission } from "@/shared/auth/Can";
import { useCurrentUser } from "@/shared/auth/session";
import { type BarAction } from "@/shared/ui/ActionBar";
import { useContractTypes } from "./useCatalog";
import { getContract, transitionContract } from "../api";
import { useOrganizationNames } from "./useOrganizationNames";
import { useUrlChoice } from "./useUrlChoice";
import { problemOf } from "../lib/draftForm";
import { useErrorText } from "../lib/errorText";
import { reviewActions } from "../lib/review";
import { isEditableDraft, partyOf } from "../lib/states";
import type { Contract, ReviewAction } from "../types";
import { RUNNING, type Names } from "../components/review/types";

type Problem = ReturnType<typeof problemOf>;
/** A step refused because the contract moved on: the screen reloads it. */
const STALE = new Set([
  "VERSION_CONFLICT",
  "CONFIRMATION_RESET",
  "INVALID_TRANSITION",
]);

/** CodeCash's contract tabs, in its order; amendments and liquidation once the contract is signed. */
export const TABS = [
  "documents",
  "milestones",
  "smart",
  "events",
  "history",
  "signing",
  "amendments",
  "liquidation",
  "participants",
] as const;
export type TabKey = (typeof TABS)[number];

/**
 * What the contract page knows and can do, apart from how it draws it: the contract (read only by
 * its members, BR-A01), the review step in flight and its refusal, the names of both parties, the
 * review actions this user may take and the page's tools. The page keeps only the layout.
 */
export function useContractReview(id: string) {
  // Names of the types the administrator added, registered before the page draws them.
  useContractTypes();
  const { t } = useTranslation("contracts");
  const { message } = App.useApp();
  const errorText = useErrorText();
  const navigate = useNavigate();
  const user = useCurrentUser();
  const canDraft = usePermission("contracts:draft-write");
  const canDigitize = usePermission("contracts:digitize");
  const canSignSlots = usePermission("contracts:signature-slots");
  const canVerifySigning = usePermission("signing:verify");
  const canSeeActivity = usePermission("audit-entries:read");
  const queryClient = useQueryClient();
  const nameOf = useOrganizationNames();
  const [problem, setProblem] = useState<Problem>();
  // The open tab lives in the URL (`?tab=signing`): a shared link or a reload shows the same one.
  const [tab, setTab] = useUrlChoice<TabKey>("tab", TABS, "milestones");
  // `?tab=comments` (a notification's link) opens the parties' thread, which is not a tab.
  const [search] = useSearchParams();
  const requested = search.get("tab");
  const key = ["contract", id];
  const contract = useQuery({ queryKey: key, queryFn: () => getContract(id) });

  const step = useMutation({
    mutationFn: ({
      action,
      version,
      reason,
    }: {
      action: ReviewAction;
      version: number;
      reason?: string;
    }) => transitionContract(id, version, action, reason),
    onMutate: () => setProblem(undefined),
    onSuccess: (saved: Contract, { action }) => {
      queryClient.setQueryData(key, saved);
      void queryClient.invalidateQueries({ queryKey: ["contracts"] });
      void message.success(t(`review.done.${action}`));
      // As CodeCash, a draft sent to signing goes on to its signature positions.
      if (action === "SEND_TO_SIGN" && canSignSlots)
        void navigate(
          `/contracts/${encodeURIComponent(saved.id)}/sign-positions`,
        );
      if (action === "REOPEN" && canDraft)
        void navigate(`/contracts/new?draft=${encodeURIComponent(saved.id)}`);
    },
    onError: (error) => {
      const found = problemOf(error);
      setProblem(found);
      if (STALE.has(found.code))
        void queryClient.invalidateQueries({ queryKey: key });
    },
  });

  const data = contract.data;
  const party = data ? partyOf(user.organizationId, data) : null;
  const actions = data ? reviewActions(data, party, canDraft) : [];
  const editable =
    !!data && party === "BUYER" && canDraft && isEditableDraft(data.state);
  const codes = [...new Set((problem?.issues ?? []).map((item) => item.code))];
  // The names stored with the contract first; the lookup for older contracts without them.
  const names: Names | null = data
    ? {
        buyer: data.buyerName ?? nameOf(data.organizationId),
        supplier: data.supplierName ?? nameOf(data.supplierId),
        who: (userId) =>
          userId === user.id
            ? t("draft.members.you", { name: user.displayName })
            : userId,
        organizationOf: (side) =>
          side === "BUYER"
            ? (data.buyerName ?? nameOf(data.organizationId))
            : (data.supplierName ?? nameOf(data.supplierId)),
      }
    : null;
  const path = data ? `/contracts/${encodeURIComponent(data.id)}` : "";

  // The guide and the page's tools; the steps of the review (send, confirm) stay buttons beside.
  const tools: BarAction[] = data
    ? [
        ...((data.state === "AGREED" || data.state === "SIGNING") &&
        canVerifySigning
          ? [
              {
                key: "signing",
                label: t("contractList.actions.signNow"),
                icon: <HighlightOutlined />,
                pinned: true,
                button: { type: "primary" } as const,
                onClick: () => navigate(`${path}/signing`),
                testId: "review-signing",
              },
            ]
          : []),
        ...(RUNNING.has(data.state)
          ? [
              {
                key: "execution",
                label: t("detail.actions.execution"),
                icon: <ScheduleOutlined />,
                pinned: true,
                onClick: () =>
                  navigate(
                    `/execution/contracts/${encodeURIComponent(data.id)}`,
                  ),
                testId: "review-execution",
              },
            ]
          : []),
        ...(editable
          ? [
              {
                key: "edit",
                label: t("review.actions.edit"),
                icon: <EditOutlined />,
                onClick: () =>
                  navigate(
                    `/contracts/new?draft=${encodeURIComponent(data.id)}&step=0`,
                  ),
                testId: "review-edit",
              },
            ]
          : []),
        ...(party === "BUYER" && canDigitize
          ? [
              {
                key: "digitize",
                label: t("digitize.open"),
                icon: <OrderedListOutlined />,
                onClick: () => navigate(`${path}/digitize`),
                testId: "review-digitize",
              },
            ]
          : []),
        ...(party === "BUYER" && canSignSlots && data.state === "AGREED"
          ? [
              {
                key: "positions",
                label: t("review.actions.signPositions"),
                icon: <HighlightOutlined />,
                onClick: () => navigate(`${path}/sign-positions`),
                testId: "review-sign-positions",
              },
            ]
          : []),
        ...(data.state === "ACTIVE" && canVerifySigning
          ? [
              {
                key: "verify",
                label: t("contractList.actions.verify"),
                icon: <AuditOutlined />,
                onClick: () =>
                  navigate(`/verify/${encodeURIComponent(data.id)}`),
                testId: "review-verify",
              },
            ]
          : []),
        ...(canSeeActivity
          ? [
              {
                key: "activity",
                label: t("detail.actions.activity"),
                icon: <HistoryOutlined />,
                onClick: () =>
                  navigate(
                    `/activity-log?contract=${encodeURIComponent(data.id)}`,
                  ),
                testId: "review-activity",
              },
            ]
          : []),
      ]
    : [];

  return {
    t,
    errorText,
    navigate,
    user,
    canVerifySigning,
    queryClient,
    tab,
    setTab,
    requested,
    key,
    contract,
    step,
    data,
    party,
    actions,
    editable,
    codes,
    problem,
    names,
    path,
    tools,
  };
}

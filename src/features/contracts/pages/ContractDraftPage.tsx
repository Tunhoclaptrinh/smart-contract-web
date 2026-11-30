import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import dayjs from "dayjs";
import { Alert, App, Button, Space, Steps } from "antd";
import { PageContainer } from "@scw/ui";
import { withPermission } from "@/shared/auth/Can";
import { useCurrentUser } from "@/shared/auth/session";
import { AppPage } from "@/shared/layout/AppPage";
import { PageState } from "@/shared/ui/PageState";
import {
  createContract,
  getContract,
  listTemplates,
  patchContract,
  putMembers,
  putMilestones,
} from "../api";
import { MembersStep } from "../components/MembersStep";
import { MilestoneBuilder } from "../components/MilestoneBuilder";
import { TermsStep } from "../components/TermsStep";
import { usePersistentDraft } from "../hooks/usePersistentDraft";
import {
  fromContract,
  fromTemplate,
  listProblems,
  problemOf,
  toTerms,
  type TermsForm,
} from "../lib/draftForm";
import { toMembers, toSigners, type MemberRow } from "../lib/members";
import { toMilestoneInputs } from "../lib/milestones";
import { isEditableDraft } from "../lib/states";
import type { Contract, Milestone, Signer } from "../types";

const STEPS = ["terms", "milestones", "members"] as const;
type Problem = ReturnType<typeof problemOf>;

/** The terms form as stored in the browser: the period as two calendar dates. */
const termsCodec = {
  write: (form: Partial<TermsForm>) => ({
    ...form,
    period: form.period?.map((day) => day.format("YYYY-MM-DD")),
  }),
  read: (stored: unknown): Partial<TermsForm> | undefined => {
    if (!stored || typeof stored !== "object") return undefined;
    const value = stored as Partial<TermsForm> & { period?: string[] };
    return {
      ...value,
      period:
        value.period?.length === 2
          ? [dayjs(value.period[0]), dayjs(value.period[1])]
          : undefined,
    };
  },
};

/**
 * Drafting a contract in three steps (buyer, `contracts:draft-write`): the terms create the draft
 * (`POST /contracts`), then the milestones cut from the workflow and the members and signers are
 * edited on it. Each save sends the version the drafter read; a 409 reloads the latest one. Input
 * typed before the draft exists is kept in the browser (`usePersistentDraft`).
 */
function ContractDraftPage() {
  const { t } = useTranslation("contracts");
  const { message } = App.useApp();
  const user = useCurrentUser();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const draftId = params.get("draft");
  const step = Math.min(
    STEPS.length - 1,
    Math.max(0, Number(params.get("step") ?? (draftId ? 1 : 0)) || 0),
  );
  const [problem, setProblem] = useState<Problem>();
  const unsaved = usePersistentDraft(
    `scw.contractDraft.${user.id}`,
    termsCodec,
  );
  // Whether this visit opened with input restored, and a counter to reopen the form empty.
  const [restored, setRestored] = useState(() => !draftId && !!unsaved.draft);
  const [formRound, setFormRound] = useState(0);
  const discard = () => {
    unsaved.clear();
    setRestored(false);
    setFormRound((round) => round + 1);
  };

  const templates = useQuery({
    queryKey: ["contract-templates"],
    queryFn: listTemplates,
    staleTime: 60_000,
  });
  const contractKey = ["contract", draftId];
  const contract = useQuery({
    queryKey: contractKey,
    queryFn: () => getContract(draftId ?? ""),
    enabled: !!draftId,
  });

  const goTo = (next: number, id = draftId) => {
    setProblem(undefined);
    setParams(id ? { draft: id, step: String(next) } : {});
  };
  /** A saved version: the screen and the list read it from now on. */
  const accept = (saved: Contract) => {
    queryClient.setQueryData(["contract", saved.id], saved);
    void queryClient.invalidateQueries({ queryKey: ["contracts"] });
  };
  const fail = (error: unknown) => {
    const found = problemOf(error);
    setProblem(found);
    if (found.code === "VERSION_CONFLICT")
      void queryClient.invalidateQueries({ queryKey: contractKey });
  };

  const saveTerms = useMutation({
    mutationFn: (form: TermsForm) => {
      const terms = toTerms(form);
      if (contract.data)
        return patchContract(contract.data.id, contract.data.version, terms);
      const template = templates.data?.contractTemplates.find(
        (item) => item.id === form.templateId,
      );
      return createContract({
        ...terms,
        templateId: form.templateId ?? "",
        templateVersion: template?.version ?? 1,
      });
    },
    onSuccess: (saved) => {
      accept(saved);
      if (!draftId) {
        unsaved.clear();
        setRestored(false);
        void message.success(t("draft.created", { code: saved.code }));
      } else void message.success(t("draft.saved"));
      goTo(1, saved.id);
    },
    onError: fail,
  });
  const saveMilestones = useMutation({
    mutationFn: (rows: Milestone[]) =>
      putMilestones(
        contract.data!.id,
        contract.data!.version,
        toMilestoneInputs(rows),
      ),
    onSuccess: (saved) => {
      accept(saved);
      void message.success(t("draft.saved"));
      goTo(2);
    },
    onError: fail,
  });
  const saveMembers = useMutation({
    mutationFn: async ({
      rows,
      signers,
    }: {
      rows: MemberRow[];
      signers: Signer[];
    }) => {
      const current = contract.data!;
      const withMembers = await putMembers(
        current.id,
        current.version,
        toMembers(rows),
      );
      accept(withMembers);
      return patchContract(current.id, withMembers.version, {
        signers: toSigners(signers),
      });
    },
    onSuccess: (saved) => {
      accept(saved);
      void message.success(t("draft.saved"));
    },
    onError: fail,
  });

  const failure = templates.error ?? contract.error;
  const loading = templates.isPending || (!!draftId && contract.isPending);
  const locked = contract.data && !isEditableDraft(contract.data.state);
  const fields = problem?.fields ?? {};
  const errors = problem ? problemErrors(problem) : [];
  const newDraftDefaults = () => {
    const first = templates.data?.contractTemplates.find((item) => item.active);
    return { ...(first ? fromTemplate(first) : {}), ...unsaved.draft };
  };

  return (
    <AppPage
      active="contracts"
      breadcrumb={[
        { label: t("breadcrumb.contracts"), to: "/contracts" },
        { label: contract.data?.code ?? t("breadcrumb.new") },
      ]}
    >
      <PageContainer>
        <Space orientation="vertical" size={20} style={{ width: "100%" }}>
          <Steps
            current={step}
            onChange={draftId ? goTo : undefined}
            items={STEPS.map((key) => ({
              title: t(`draft.steps.${key}`),
              disabled: !draftId && key !== "terms",
            }))}
          />
          {failure ? (
            <PageState
              kind="error"
              onRetry={() => {
                void templates.refetch();
                if (draftId) void contract.refetch();
              }}
            />
          ) : null}
          {loading && !failure ? <PageState kind="loading" /> : null}
          {locked ? (
            <Alert
              type="warning"
              showIcon
              title={t("draft.notEditable", {
                code: contract.data?.code,
                state: t(`status.${contract.data?.state}`),
              })}
            />
          ) : null}
          {problem ? (
            <Alert
              type="error"
              showIcon
              data-testid="draft-error"
              title={
                problem.code === "VERSION_CONFLICT"
                  ? t("draft.conflict")
                  : t(`errors.${problem.code}`, {
                      defaultValue: t("errors.UNKNOWN"),
                    })
              }
              description={
                errors.length > 1 ? (
                  <ul style={{ margin: 0, paddingInlineStart: 18 }}>
                    {errors.map((code) => (
                      <li key={code}>
                        {t(`errors.${code}`, {
                          defaultValue: t("errors.INVALID"),
                        })}
                      </li>
                    ))}
                  </ul>
                ) : undefined
              }
            />
          ) : null}
          {restored && !draftId && step === 0 ? (
            <Alert
              type="info"
              showIcon
              title={t("draft.restored")}
              action={
                <Button size="small" onClick={discard}>
                  {t("draft.discard")}
                </Button>
              }
            />
          ) : null}

          {!loading && !failure && !locked && step === 0 ? (
            <TermsStep
              // A new version, or discarded input, opens the form afresh.
              key={contract.data?.version ?? `new-${formRound}`}
              templates={(templates.data?.contractTemplates ?? []).filter(
                (item) => item.active,
              )}
              initial={
                contract.data ? fromContract(contract.data) : newDraftDefaults()
              }
              saved={!!contract.data}
              problems={fields}
              busy={saveTerms.isPending}
              onChange={draftId ? undefined : unsaved.save}
              onSubmit={(form) => saveTerms.mutate(form)}
            />
          ) : null}
          {contract.data && !locked && step === 1 ? (
            <MilestonesPanel
              key={contract.data.version}
              contract={contract.data}
              problems={listProblems(errorsOf(problem), "milestones")}
              busy={saveMilestones.isPending}
              onSubmit={(rows) => saveMilestones.mutate(rows)}
            />
          ) : null}
          {contract.data && !locked && step === 2 ? (
            <>
              <MembersStep
                key={contract.data.version}
                milestones={contract.data.milestones}
                members={contract.data.members}
                signers={contract.data.signers}
                problems={{
                  members: listProblems(errorsOf(problem), "members"),
                  signers: listProblems(errorsOf(problem), "signers"),
                }}
                busy={saveMembers.isPending}
                onSubmit={(rows, signers) =>
                  saveMembers.mutate({ rows, signers })
                }
              />
              <Button onClick={() => navigate("/contracts")}>
                {t("draft.done")}
              </Button>
            </>
          ) : null}
        </Space>
      </PageContainer>
    </AppPage>
  );
}

/** Step 2: the milestones of the saved version, edited in place until saved. */
function MilestonesPanel({
  contract,
  problems,
  busy,
  onSubmit,
}: {
  contract: Contract;
  problems: Record<number, Record<string, string>>;
  busy: boolean;
  onSubmit: (rows: Milestone[]) => void;
}) {
  const { t } = useTranslation("contracts");
  const [rows, setRows] = useState(contract.milestones);
  return (
    <Space orientation="vertical" size={16} style={{ width: "100%" }}>
      <Alert type="info" showIcon title={t("draft.milestones.intro")} />
      <MilestoneBuilder value={rows} onChange={setRows} problems={problems}>
        <MilestoneBuilder.Table />
        <MilestoneBuilder.Total />
      </MilestoneBuilder>
      <Button
        type="primary"
        loading={busy}
        onClick={() => onSubmit(rows)}
        data-testid="milestones-submit"
      >
        {t("draft.milestones.save")}
      </Button>
    </Space>
  );
}

/** The field list of a refusal, kept on the problem for the steps that read rows from it. */
function errorsOf(problem: Problem | undefined) {
  return problem?.issues ?? [];
}

/** Every distinct code of a refusal, for the banner. */
function problemErrors(problem: Problem) {
  return [...new Set(problem.issues.map((issue) => issue.code))];
}

export default withPermission(ContractDraftPage, "contracts:draft-write");

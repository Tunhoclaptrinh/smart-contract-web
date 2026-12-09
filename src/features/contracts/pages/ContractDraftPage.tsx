import "../registerLocales";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import dayjs from "dayjs";
import { Alert, App, Button, Flex, Space, Typography } from "antd";
import { PageContainer } from "@scw/ui";
import { ApiError } from "@scw/api-client";
import { withPermission } from "@/shared/auth/Can";
import { useCurrentUser } from "@/shared/auth/session";
import { AppPage } from "@/shared/layout/AppPage";
import { PageState } from "@/shared/ui/PageState";
import { useContractTypes } from "../hooks/useCatalog";
import { formatDecimalString } from "@/shared/lib/format";
import { SplitView } from "@/shared/ui/SplitView";
import {
  createContract,
  getContract,
  listTemplates,
  patchContract,
  putMembers,
  putMilestones,
  listMilestoneTypes,
  listPeople,
  transitionContract,
} from "../api";
import pageStyles from "./ContractDraftPage.module.css";
import milestoneStyles from "../components/MilestoneBuilder.module.css";
import { ContractJourney } from "../components/ContractJourney";
import { MembersStep } from "../components/MembersStep";
import { SendReview } from "../components/SendReview";
import { ContractPreview } from "../components/ContractPreview";
import { MilestoneBuilder } from "../components/MilestoneBuilder";
import { MilestoneSuggest } from "../components/MilestoneSuggest";
import { PagePreviewPanel } from "../components/PagePreviewPanel";
import { TermsStep } from "../components/TermsStep";
import { useContractDocuments } from "../hooks/useContractDocuments";
import { useOrganizations } from "../hooks/useOrganizationNames";
import { usePeople } from "../hooks/usePeople";
import { usePersistentDraft } from "../hooks/usePersistentDraft";
import {
  fromContract,
  fromTemplate,
  isStoredTerms,
  listProblems,
  problemOf,
  toTerms,
  type TermsDraft,
  type TermsForm,
} from "../lib/draftForm";
import { toMembers, toSigners, type MemberRow } from "../lib/members";
import { useErrorText } from "../lib/errorText";
import { toMilestoneInputs } from "../lib/milestones";
import { contractSample, sampleSigners } from "../lib/sample";
import { isEditableDraft } from "../lib/states";
import type { ContractReading } from "../lib/suggestions";
import type { Contract, Milestone, Signer } from "../types";

const STEPS = ["terms", "milestones", "members"] as const;
/** A calendar day as the service takes it. */
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
type Problem = ReturnType<typeof problemOf>;

/** The terms form as stored in the browser: the period as two calendar dates. */
const termsCodec = {
  write: (form: TermsDraft) => ({
    ...form,
    period: form.period?.map((day) => day?.format("YYYY-MM-DD") ?? null),
  }),
  read: (stored: unknown): TermsDraft | undefined => {
    // What this page wrote itself (`write` above); anything else opens a fresh form.
    if (!isStoredTerms(stored)) return undefined;
    const { period, ...rest } = stored;
    // Without a valid period the template's default dates stay.
    return period?.length === 2 && period[0] && period[1]
      ? { ...rest, period: [dayjs(period[0]), dayjs(period[1])] }
      : rest;
  },
};

/**
 * Drafting a contract in three steps (buyer, `contracts:draft-write`): the terms create the draft
 * (`POST /contracts`), then the milestones cut from the workflow and the members and signers are
 * edited on it. Each save sends the version the drafter read; a 409 reloads the latest one. Input
 * typed before the draft exists is kept in the browser (`usePersistentDraft`).
 */
/**
 * The terms were saved but a file upload after them failed: the draft as saved travels with the
 * error, so the page still takes it (no second draft on the next click, no stale version).
 */
class SavedThenUploadFailed extends Error {
  constructor(
    readonly saved: Contract,
    readonly reason: unknown,
  ) {
    super("UPLOAD_AFTER_SAVE_FAILED");
  }
}

function ContractDraftPage() {
  // Names of the types the administrator added, registered before the page draws them.
  useContractTypes();
  const { t } = useTranslation("contracts");
  const { message } = App.useApp();
  const errorText = useErrorText();
  const user = useCurrentUser();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const draftId = params.get("draft");
  // Only a saved draft has later steps.
  const step = draftId
    ? Math.min(
        STEPS.length - 1,
        Math.max(0, Number(params.get("step") ?? 1) || 0),
      )
    : 0;
  const [problem, setProblem] = useState<Problem>();
  const [focusPenalty, setFocusPenalty] = useState(false);
  const unsaved = usePersistentDraft(
    `scw.contractDraft.${user.id}`,
    termsCodec,
  );
  // Whether this visit opened with input restored, and a counter to reopen the form empty.
  const [restored, setRestored] = useState(() => !draftId && !!unsaved.draft);
  const [formRound, setFormRound] = useState(0);
  // Milestones read from the contract file on step 1, confirmed on step 2 without reading it again.
  const [preread, setPreread] = useState<ContractReading | null>(null);
  // The drafter checked the saved terms against the contract text (step 3, before sending).
  const [reviewed, setReviewed] = useState(false);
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
  // The document section: the own text, the contract file and its appendices.
  const documents = useContractDocuments(contract.data);
  // Names of the draft's signers on the document beside step 1.
  const people = usePeople(contract.data?.supplierId);
  const organizations = useOrganizations();

  const goTo = (next: number, id = draftId) => {
    setProblem(undefined);
    setParams(id ? { draft: id, step: String(next) } : {});
  };
  /** A saved version: the screen and the list read it from now on. */
  const openReview = (id: string) =>
    void navigate(`/contracts/${encodeURIComponent(id)}`);
  const accept = (saved: Contract) => {
    setProblem(undefined);
    queryClient.setQueryData(["contract", saved.id], saved);
    void queryClient.invalidateQueries({ queryKey: ["contracts"] });
  };
  const fail = (error: unknown) => {
    const found = problemOf(error);
    setProblem(found);
    if (found.code === "VERSION_CONFLICT")
      void queryClient.invalidateQueries({ queryKey: contractKey });
  };

  /** Uploads the files chosen since, keeping the saved draft if an upload fails. */
  const uploadAfter = async (saved: Contract) => {
    try {
      return await documents.upload(saved);
    } catch (reason) {
      throw new SavedThenUploadFailed(saved, reason);
    }
  };
  /**
   * The page takes the draft as the service saved it and moves on to the milestones; with
   * `stay`, it keeps the terms step open (a file still to go up) on the saved draft.
   */
  const settleTerms = (saved: Contract, stay = false) => {
    // A template with another signing order leaves no signers: they are picked again in step 3.
    const signersCleared =
      !!contract.data?.signers.length && !saved.signers.length;
    accept(saved);
    if (signersCleared) void message.warning(t("draft.terms.signersCleared"));
    if (!draftId) {
      unsaved.clear();
      setRestored(false);
      void message.success(t("draft.created", { code: saved.code }));
    } else void message.success(t("draft.saved"));
    goTo(stay ? 0 : 1, saved.id);
  };

  const saveTerms = useMutation({
    mutationFn: async (form: TermsForm) => {
      const body = documents.value.documentBody;
      const terms = { ...toTerms(form), documentBody: body };
      const template = templates.data?.contractTemplates.find(
        (item) => item.active && item.id === form.templateId,
      );
      if (contract.data) {
        // Another template picked by the drafter; the service copies it again.
        const switched =
          !!form.templateId && form.templateId !== contract.data.templateId;
        if (switched && !template)
          throw new ApiError(409, "CONTRACT_TEMPLATE_UNAVAILABLE", "");
        // Another milestone template cuts the milestones again: sent only when it changed.
        const workflowChanged =
          !!form.workflowId &&
          form.workflowId !== contract.data.workflowTemplate;
        // Unchanged schedule inputs must not ask the service to cut the edited milestones again.
        const changes: Parameters<typeof patchContract>[2] = { ...terms };
        for (const key of [
          "type",
          "valueVnd",
          "startDate",
          "endDate",
        ] as const) {
          if (changes[key] === contract.data[key]) delete changes[key];
        }
        return uploadAfter(
          await patchContract(contract.data.id, contract.data.version, {
            ...changes,
            ...(workflowChanged ? { workflowId: form.workflowId } : {}),
            ...(switched && template
              ? { templateId: template.id, templateVersion: template.version }
              : {}),
          }),
        );
      }
      // A restored draft may name a template retired since: never guess its version.
      if (!template)
        throw new ApiError(409, "CONTRACT_TEMPLATE_UNAVAILABLE", "");
      // Then the files, once the draft has a code.
      return uploadAfter(
        await createContract({
          ...toTerms(form),
          // Left empty, the draft takes the template's text.
          ...(body.trim() ? { documentBody: body } : {}),
          templateId: template.id,
          templateVersion: template.version,
          ...(form.workflowId ? { workflowId: form.workflowId } : {}),
        }),
      );
    },
    onSuccess: (saved) => settleTerms(saved),
    onError: (error) => {
      if (!(error instanceof SavedThenUploadFailed)) return fail(error);
      // The terms are saved: take that draft, stay on the terms, and say the file did not go up.
      settleTerms(error.saved, true);
      fail(error.reason);
    },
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
  // Milestones taken from the contract file are saved at once, so the service prices their new
  // shares and the table shows the amounts that follow them; the drafter stays on step 2.
  const applyMilestones = useMutation({
    mutationFn: (rows: Milestone[]) =>
      putMilestones(
        contract.data!.id,
        contract.data!.version,
        toMilestoneInputs(rows),
      ),
    onSuccess: (saved) => {
      accept(saved);
      void message.success(t("draft.milestones.appliedSaved"));
    },
    onError: fail,
  });
  const saveMembers = useMutation({
    mutationFn: async ({
      rows,
      signers,
      send,
    }: {
      rows: MemberRow[];
      signers: Signer[];
      send: boolean;
    }) => {
      const current = contract.data!;
      const withMembers = await putMembers(
        current.id,
        current.version,
        toMembers(rows),
      );
      // Signing needs the supplier's name in the terms (no review step records it any more):
      // the directory names the supplier's company, as it lists its people.
      // A supplier with no account has no directory entry: its typed name is the name.
      const supplierName =
        current.supplierName?.trim() || !current.supplierId
          ? undefined
          : await queryClient
              .fetchQuery({
                queryKey: ["directory-people", current.supplierId],
                queryFn: () => listPeople(current.supplierId ?? undefined),
                staleTime: 5 * 60_000,
              })
              .then((list) => list.organization.name.trim() || undefined)
              .catch(() => undefined);
      let saved: Contract;
      try {
        saved = await patchContract(current.id, withMembers.version, {
          signers: toSigners(signers),
          ...(supplierName ? { supplierName } : {}),
        });
      } catch (error) {
        // The members are saved: keep that version, and the signers the user chose on screen.
        accept(withMembers);
        throw error;
      }
      if (!send) return { saved, sent: false };
      try {
        return {
          saved: await transitionContract(
            saved.id,
            saved.version,
            "SEND_TO_SIGN",
          ),
          sent: true,
        };
      } catch (error) {
        // Saved but not ready to sign: the step stays, with what the service found.
        accept(saved);
        throw error;
      }
    },
    // The last step. A finished draft goes on to its signature positions; saved
    // only, the drafter goes on to the contract.
    onSuccess: ({ saved, sent }) => {
      accept(saved);
      if (sent) {
        void message.success(t("draft.sentToSign"));
        void navigate(
          `/contracts/${encodeURIComponent(saved.id)}/sign-positions`,
        );
        return;
      }
      void message.success(t("draft.savedToReview"));
      openReview(saved.id);
    },
    onError: fail,
  });

  const failure = templates.error ?? contract.error;
  const loading = templates.isPending || (!!draftId && contract.isPending);
  useEffect(() => {
    if (!focusPenalty || step !== 0 || loading) return;
    const input = document.querySelector<HTMLInputElement>(
      '[data-testid="terms-max-penalty"]',
    );
    if (input) {
      input.scrollIntoView?.({ block: "center" });
      input.focus({ preventScroll: true });
      setFocusPenalty(false);
    }
  }, [focusPenalty, step, loading]);
  const locked = contract.data && !isEditableDraft(contract.data.state);
  const fields = problem?.fields ?? {};
  const issues = problem?.issues ?? [];
  const codes = [...new Set(issues.map((issue) => issue.code))];
  const newDraftDefaults = () => {
    const first = templates.data?.contractTemplates.find((item) => item.active);
    return { ...(first ? fromTemplate(first) : {}), ...unsaved.draft };
  };

  return (
    <AppPage
      // A new draft lights "Upload contract"; going on with a saved one stays under Contracts.
      active={draftId ? "contracts" : "upload"}
      breadcrumb={[
        { label: t("breadcrumb.contracts"), to: "/contracts" },
        { label: contract.data?.code ?? t("breadcrumb.new") },
      ]}
    >
      <PageContainer>
        <Space orientation="vertical" size={20} style={{ width: "100%" }}>
          {/* One bar for the whole way into force: drafting here, then signing's pages. */}
          <ContractJourney
            current={step}
            onChange={draftId ? goTo : undefined}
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
                codes.length > 1 ? (
                  <ul style={{ margin: 0, paddingInlineStart: 18 }}>
                    {codes.map((code) => (
                      <li key={code}>{errorText(code)}</li>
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
              code={contract.data?.code}
              // A new version, or discarded input, opens the form afresh.
              key={contract.data?.version ?? `new-${formRound}`}
              templates={(templates.data?.contractTemplates ?? []).filter(
                (item) => item.active,
              )}
              workflows={templates.data?.workflows ?? []}
              initial={
                contract.data ? fromContract(contract.data) : newDraftDefaults()
              }
              saved={!!contract.data}
              problems={fields}
              busy={saveTerms.isPending}
              onChange={draftId ? undefined : unsaved.save}
              onSubmit={(form) => saveTerms.mutate(form)}
              documents={documents}
              documentId={contract.data?.documentId ?? undefined}
              signingSteps={contract.data?.signers.length ?? 0}
              milestones={contract.data?.milestones}
              onRead={setPreread}
              tiers={contract.data?.approvalTiers}
              signers={
                contract.data
                  ? sampleSigners(
                      contract.data.signers,
                      (id) => people.find(id)?.name,
                    )
                  : undefined
              }
            />
          ) : null}
          {contract.data && !locked && step === 1 ? (
            <MilestonesPanel
              key={contract.data.version}
              contract={contract.data}
              problems={listProblems(issues, "milestones")}
              busy={saveMilestones.isPending || applyMilestones.isPending}
              onSubmit={(rows) => saveMilestones.mutate(rows)}
              onEditPenalty={() => {
                setFocusPenalty(true);
                goTo(0);
              }}
              onApplied={(rows) => applyMilestones.mutate(rows)}
              preread={preread}
              onPrereadShown={() => setPreread(null)}
            />
          ) : null}
          {contract.data && !locked && step === 2 ? (
            <MembersStep
              key={`${contract.data.id}:${contract.data.version}`}
              milestones={contract.data.milestones}
              members={contract.data.members}
              signers={contract.data.signers}
              signerRoles={contract.data.templateSnapshot?.signerRoles}
              templateId={
                contract.data.templateSnapshot?.id ?? contract.data.templateId
              }
              templateName={contract.data.templateSnapshot?.name}
              approvalPolicy={contract.data.approvalPolicy}
              supplierId={contract.data.supplierId}
              deviationRequired={contract.data.deviationRequired}
              problems={{
                members: listProblems(issues, "members"),
                signers: listProblems(issues, "signers"),
              }}
              busy={saveMembers.isPending}
              onSubmit={(rows, signers, send) =>
                saveMembers.mutate({ rows, signers, send })
              }
              onReview={() => openReview(contract.data!.id)}
              preview={(members, signers) => (
                <div
                  className={`${pageStyles.side} ${pageStyles.membersPreview}`}
                  data-testid="members-contract-preview"
                >
                  <PagePreviewPanel
                    sample={contractSample(
                      {
                        ...contract.data!,
                        members: toMembers(members),
                        signers,
                      },
                      (id) => people.find(id)?.name,
                      contract.data!.milestones,
                      organizations.nameOf(contract.data!.supplierId),
                    )}
                    fallback={
                      <ContractPreview
                        terms={{
                          ...contract.data!,
                          buyer:
                            contract.data!.buyerName ??
                            contract.data!.organizationId,
                          supplier:
                            contract.data!.supplierName ??
                            organizations.nameOf(contract.data!.supplierId),
                        }}
                      />
                    }
                    documentId={contract.data!.documentId ?? undefined}
                    name={contract.data!.document?.name ?? ""}
                  />
                </div>
              )}
              review={
                <SendReview
                  contract={contract.data}
                  confirmed={reviewed}
                  onConfirm={setReviewed}
                />
              }
              sendReady={reviewed}
            />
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
  onApplied,
  preread = null,
  onPrereadShown,
  onEditPenalty,
}: {
  contract: Contract;
  problems: Record<number, Record<string, string>>;
  busy: boolean;
  onSubmit: (rows: Milestone[]) => void;
  /** Milestones taken from the contract file, saved at once so the service prices them. */
  onApplied?: (rows: Milestone[]) => void;
  /** Read on step 1 from the contract file: its milestones open for confirming at once. */
  preread?: ContractReading | null;
  onPrereadShown?: () => void;
  onEditPenalty: () => void;
}) {
  const { t } = useTranslation("contracts");
  const [rows, setRows] = useState(contract.milestones);
  const { modal } = App.useApp();
  const editPenalty = () => {
    if (JSON.stringify(rows) === JSON.stringify(contract.milestones)) {
      onEditPenalty();
      return;
    }
    modal.confirm({
      title: t("draft.milestones.penalty.unsavedTitle"),
      content: t("draft.milestones.penalty.unsavedBody"),
      okText: t("draft.milestones.penalty.leave"),
      cancelText: t("draft.milestones.penalty.stay"),
      onOk: onEditPenalty,
    });
  };
  // The milestone types of the contract's rule set: the only ones a drafter may add.
  const addable = useQuery({
    queryKey: ["contract-milestone-types", contract.ruleSetId, false],
    queryFn: () => listMilestoneTypes(String(contract.ruleSetId)),
    enabled: !!contract.ruleSetId,
    staleTime: 5 * 60 * 1000,
  });
  const people = usePeople(contract.supplierId);
  const organizations = useOrganizations();
  // As step 1: the contract document stays beside the milestones, so the drafter sets the
  // payment stages and due dates while reading the clauses they come from.
  const document = (
    <PagePreviewPanel
      // The rows being edited: the document's Article 4 follows the table beside it.
      sample={contractSample(
        contract,
        (id) => people.find(id)?.name,
        rows,
        organizations.nameOf(contract.supplierId),
      )}
      fallback={
        <ContractPreview
          terms={{
            code: contract.code,
            title: contract.title,
            type: contract.type,
            buyer: contract.buyerName ?? contract.organizationId,
            supplier: contract.supplierName ?? contract.supplierId ?? "",
            valueVnd: contract.valueVnd,
            startDate: contract.startDate,
            endDate: contract.endDate,
            graceDays: contract.graceDays,
            penaltyRatePct: contract.penaltyRatePct,
            maxPenaltyPct: contract.maxPenaltyPct,
            paymentTermDays: contract.paymentTermDays,
            latePaymentRatePct: contract.latePaymentRatePct,
            documentBody: contract.documentBody,
          }}
        />
      }
      documentId={contract.documentId ?? undefined}
      name={contract.document?.name ?? ""}
    />
  );
  const editor = (
    <Space orientation="vertical" size={16} style={{ width: "100%" }}>
      <Alert type="info" showIcon title={t("draft.milestones.intro")} />
      <div
        className={milestoneStyles.penalty}
        data-testid="milestone-penalty-summary"
      >
        <div className={milestoneStyles.penaltyDetails}>
          <Typography.Text strong>
            {t("draft.milestones.penalty.title")}
          </Typography.Text>
          <div className={milestoneStyles.penaltyValues}>
            <span>
              {t("draft.milestones.penalty.grace", {
                count: contract.graceDays,
              })}
            </span>
            <span>
              {t("draft.milestones.penalty.rate", {
                rate: formatDecimalString(contract.penaltyRatePct),
              })}
            </span>
            <span>
              {t("draft.milestones.penalty.cap", {
                cap: formatDecimalString(contract.maxPenaltyPct),
              })}
            </span>
          </div>
          <Typography.Text type="secondary">
            {t("draft.milestones.penalty.hint")}
          </Typography.Text>
        </div>
        <Button
          onClick={editPenalty}
          disabled={busy}
          data-testid="edit-milestone-penalty"
        >
          {t("draft.milestones.penalty.edit")}
        </Button>
      </div>
      <MilestoneSuggest
        contract={contract}
        types={addable.data?.milestoneTypes ?? []}
        current={rows}
        onApply={(applied) => {
          setRows(applied);
          // Saved at once only when every milestone has its date; a deadline the file gave as
          // "within N days of signing" waits for the drafter to pick the day, then saves as usual.
          if (applied.every((row) => ISO_DAY.test(row.dueDate)))
            onApplied?.(applied);
        }}
        opened={preread}
        onClosed={onPrereadShown}
      />
      <MilestoneBuilder
        value={rows}
        onChange={setRows}
        problems={problems}
        addable={addable.data?.milestoneTypes ?? []}
      >
        <MilestoneBuilder.Deviation
          removed={contract.removedMilestones}
          saved={contract.milestones}
        />
        <MilestoneBuilder.Table />
        <MilestoneBuilder.Add />
        <MilestoneBuilder.Summary
          approvalPolicy={contract.approvalPolicy}
          valueVnd={contract.valueVnd}
        />
      </MilestoneBuilder>
      <Flex justify="flex-end">
        <Button
          type="primary"
          loading={busy}
          onClick={() => onSubmit(rows)}
          data-testid="milestones-submit"
        >
          {t("draft.milestones.save")}
        </Button>
      </Flex>
    </Space>
  );
  return (
    <div data-testid="milestones-split">
      <SplitView
        storageKey="contract-milestones"
        defaultStart="36%"
        minStart={320}
        minEnd={620}
        stackEndFirst
        start={document}
        end={editor}
      />
    </div>
  );
}

export default withPermission(ContractDraftPage, "contracts:draft-write");

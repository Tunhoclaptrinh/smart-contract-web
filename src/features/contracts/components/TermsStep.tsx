import "../registerLocales";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Form, Typography } from "antd";
import { FormFooter } from "@scw/ui";
import { useCurrentUser } from "@/shared/auth/session";
import { DemoFillButton } from "@/shared/ui/DemoFillButton";
import { Section } from "@/shared/ui/Section";
import { SplitView } from "@/shared/ui/SplitView";
import { useOrganizations } from "../hooks/useOrganizationNames";
import type { ContractDocumentsState } from "../hooks/useContractDocuments";
import { useTermsForm } from "../hooks/useTermsForm";
import type { ApprovalTier, TermsDraft, TermsForm } from "../lib/draftForm";
import { useContractTypes } from "../hooks/useCatalog";
import { sampleInput, sampleMilestones } from "../lib/sample";
import type {
  ApprovalPolicy,
  ContractTemplate,
  Milestone,
  Party,
  Workflow,
} from "../types";
import { ContractPreview } from "./ContractPreview";
import { ContractRead } from "./ContractRead";
import type { ContractReading } from "../lib/suggestions";
import { FileChecksPanel } from "./FileChecksPanel";
import { PagePreviewPanel } from "./PagePreviewPanel";
import { UploadDetailsSection } from "./UploadDetailsSection";
import { UploadDocumentSection } from "./UploadDocumentSection";
import { UploadTermsSection } from "./UploadTermsSection";
import styles from "./ContractUploadForm.module.css";
import pageStyles from "../pages/ContractDraftPage.module.css";

const POLICIES: ApprovalPolicy[] = [
  "AUTO_IF_ALL_CONDITIONS",
  "SINGLE_BUYER_APPROVAL",
  "DUAL_APPROVAL",
  "FINANCE_PLUS_OWNER",
];

const DAY = "YYYY-MM-DD";

interface Props {
  /** The saved draft's code, shown on the preview. */
  code?: string;
  /** Active templates; the picker shows only while the draft is new. */
  templates: ContractTemplate[];
  /** Active milestone templates; the drafter picks one of the type's. */
  workflows?: Workflow[];
  initial: TermsDraft;
  /** The draft exists: its template is fixed. */
  saved: boolean;
  /** Fields the service refused, by form field (`fieldProblems`). */
  problems: Record<string, string>;
  busy: boolean;
  onChange?: (values: TermsDraft) => void;
  onSubmit: (values: TermsForm) => void;
  /** CodeCash's document section: the contract's own text, its file and appendices. */
  documents?: ContractDocumentsState;
  /** The file signing keeps for the draft, shown in the "Selected document" tab. */
  documentId?: string;
  /** How many signing turns the draft has (chosen in step 3), for the "To complete" card. */
  signingSteps?: number;
  /** The saved draft's milestones and named signers, for the document beside the form. */
  milestones?: Milestone[];
  signers?: { party: Party; name: string }[];
  /** The milestones read with the terms from the contract file, for step 2 to confirm. */
  onRead?: (reading: ContractReading) => void;
  /** The approval tiers the saved draft started with. */
  tiers?: ApprovalTier[] | null;
}

/** The supplier company of the demo data, proposed by the sample button. */
const DEMO_SUPPLIER = "S015";

/**
 * Step 1, laid out as CodeCash's `ContractUploadForm`: the details, the payment terms and the
 * contract document as one form, with the sample fill on top and continue or cancel below. The
 * signing setup is step 3 here, after the milestones and members the BTL asks for (BR-A03, BR-A06).
 * The document beside the form fills in as the drafter types; the service checks every rule again.
 */
export function TermsStep({
  code,
  templates,
  workflows = [],
  initial,
  saved,
  problems,
  busy,
  onChange,
  onSubmit,
  documents,
  documentId,
  signingSteps = 0,
  milestones,
  signers,
  onRead,
  tiers: draftTiers,
}: Props) {
  const { t } = useTranslation("contracts");
  const { t: tc } = useTranslation("common");
  const navigate = useNavigate();
  const user = useCurrentUser();
  const { items: organizations, nameOf } = useOrganizations();
  const suppliers = organizations
    .filter((org) => org.kind === "SUPPLIER" && org.id !== user.organizationId)
    .map((org) => ({
      id: org.id,
      name: nameOf(org.id),
      ...(org.taxCode && { taxCode: org.taxCode }),
    }));
  const form = useTermsForm({
    initial,
    templates,
    problems,
    tiers: draftTiers,
    onChange,
    onSubmit,
  });
  const { value, fillAll, onContinue } = form;
  // How many milestones the contract file gave, once its terms were taken: step 2 offers them.
  const [fromFile, setFromFile] = useState<number | null>(null);
  // The types the administrator manages; a draft of a retired type keeps showing its own.
  const contractTypes = useContractTypes();
  const typeCodes = contractTypes.types.map((row) => row.code);
  if (value.type && !typeCodes.includes(value.type)) typeCodes.push(value.type);
  const options = {
    types: typeCodes.map((code) => ({
      value: code,
      label: contractTypes.nameOf(code),
    })),
    workflows,
    fromFile,
    policies: POLICIES,
    templates,
    suppliers,
    // The drafter reviews the digitised terms; the BTL has no directory of the buyer's people.
    reviewers: [
      {
        userId: user.id,
        name: user.displayName,
        role: user.role,
      },
    ],
  };

  const formPanel = (
    <Section>
      <ContractRead
        current={value}
        typeName={contractTypes.nameOf}
        suppliers={suppliers}
        onApply={(terms, file, result) => {
          form.fillFrom(terms);
          setFromFile(result.milestones.length);
          documents?.chooseFile(file);
          onRead?.({ file, result });
        }}
      />
      <Form
        className={styles.form}
        disabled={busy}
        layout="vertical"
        onFinish={onContinue}
        data-testid="terms-form"
      >
        <div className={styles.toolbar}>
          <Typography.Text strong>
            {t("contractUpload.sections.details")}
          </Typography.Text>
          <DemoFillButton
            disabled={busy}
            // The demo supplier (Phú Minh, S015) when it is there, so the sample team of step 3
            // has its representative; else the first company.
            onClick={() =>
              fillAll(
                (suppliers.find((s) => s.id === DEMO_SUPPLIER) ?? suppliers[0])
                  ?.id,
              )
            }
          >
            {tc("demoFill.all")}
          </DemoFillButton>
        </div>
        <UploadDetailsSection form={form} options={options} code={code} />
        <UploadTermsSection form={form} options={options} />
        {documents ? <UploadDocumentSection form={documents} /> : null}
        <div data-testid="terms-footer">
          <FormFooter
            loading={busy}
            submitText={t(saved ? "draft.terms.save" : "draft.terms.create")}
            cancelText={t("contractUpload.form.actions.cancel")}
            onCancel={() => navigate("/contracts")}
            onSubmit={onContinue}
          />
        </div>
      </Form>
    </Section>
  );

  const [start, end] = value.period ?? [];
  const [savedStart, savedEnd] = initial.period ?? [];
  // The saved milestones while what they were cut from is unchanged; else the service cuts them
  // again from the type's milestone template, as saving would.
  const sameCut =
    value.type === initial.type &&
    (value.workflowId ?? "") === (initial.workflowId ?? "") &&
    value.valueVnd === initial.valueVnd &&
    start?.format(DAY) === savedStart?.format(DAY) &&
    end?.format(DAY) === savedEnd?.format(DAY);
  const sample = sampleInput({
    code,
    title: value.title,
    type: value.type,
    workflowId: value.workflowId,
    buyer: user.roleChipOrganization || user.organizationId,
    supplier: value.supplierId ? nameOf(value.supplierId) : undefined,
    valueVnd: value.valueVnd,
    startDate: start?.format(DAY),
    endDate: end?.format(DAY),
    graceDays: value.graceDays,
    penaltyRatePct: value.penaltyRatePct,
    maxPenaltyPct: value.maxPenaltyPct,
    approvalPolicy: value.approvalPolicy,
    paymentTermDays: value.paymentTerms ? value.paymentTermDays : null,
    latePaymentRatePct: value.paymentTerms ? value.latePaymentRatePct : null,
    documentBody: documents?.value.documentBody,
    signers,
    milestones:
      milestones && sameCut ? sampleMilestones(milestones) : undefined,
  });
  const draft = (
    <ContractPreview
      terms={{
        code,
        title: value.title,
        type: value.type,
        buyer: user.roleChipOrganization || user.organizationId,
        supplier: value.supplierId ? nameOf(value.supplierId) : undefined,
        valueVnd: value.valueVnd,
        startDate: start?.format(DAY),
        endDate: end?.format(DAY),
        graceDays: value.graceDays,
        penaltyRatePct: value.penaltyRatePct,
        maxPenaltyPct: value.maxPenaltyPct,
        paymentTermDays: value.paymentTerms ? value.paymentTermDays : null,
        latePaymentRatePct: value.latePaymentRatePct,
        documentBody: documents?.value.documentBody,
      }}
    />
  );
  // As on CodeCash's upload page: the document and what is missing on the left, the form right.
  const side = (
    <div className={pageStyles.side}>
      <PagePreviewPanel
        sample={sample}
        fallback={draft}
        file={documents?.pendingFile.current ?? undefined}
        documentId={documentId ?? undefined}
        name={documents?.value.file.name ?? ""}
      />
      <FileChecksPanel
        file={documents?.value.file ?? { name: "", sizeBytes: 0, kind: "PDF" }}
        signingSteps={signingSteps}
      />
    </div>
  );
  return (
    <SplitView
      storageKey="contract-upload"
      defaultStart="44%"
      minStart={340}
      minEnd={460}
      // On a phone the form comes first; the document follows it.
      stackEndFirst
      start={side}
      end={formPanel}
    />
  );
}

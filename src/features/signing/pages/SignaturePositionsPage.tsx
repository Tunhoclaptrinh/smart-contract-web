import { type CSSProperties } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCurrentUser } from "@/shared/auth/session";
import { signerDisplayName } from "../lib/signer-display-name";
import { SigningError } from "../components/SigningError";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router-dom";
import { usePermission, withPermission } from "@/shared/auth/Can";
import { AppPage } from "@/shared/layout/AppPage";
import { PageState } from "@/shared/ui/PageState";
import { SplitView } from "@/shared/ui/SplitView";
import { getSigningConfig, signingKeys } from "../api";
import { PositionsAlerts } from "../components/PositionsAlerts";
import { PositionsCanvasCard } from "../components/PositionsCanvasCard";
import { PositionsSidebar } from "../components/PositionsSidebar";
import { WizardStepper } from "../components/WizardStepper";
import { useCanvasView } from "../hooks/useCanvasView";
import { useSlotEditor } from "../hooks/useSlotEditor";
import { cx } from "../lib/helpers";
import { analyzeLayout, pageHeightOf } from "../lib/signature-layout";
import type { SigningScreenConfig } from "../types";
import "../signingTokens.css";
import styles from "../components/SignaturePositions.module.css";

function SignaturePositionsPage() {
  const { t } = useTranslation("signing");
  const contractId = useParams().contractId ?? "";
  const client = useQueryClient();
  const canReadDirectory = usePermission("contracts:draft-write");
  const config = useQuery({
    queryKey: signingKeys.config(contractId),
    queryFn: () =>
      getSigningConfig(
        contractId,
        client.getQueryData<SigningScreenConfig>(signingKeys.config(contractId))
          ?.documentId,
        true,
        canReadDirectory,
      ),
    staleTime: Infinity,
    retry: false,
  });

  return (
    <AppPage
      active="contracts"
      breadcrumb={[
        {
          label: t("positions.breadcrumb.parent"),
          to: `/contracts/${encodeURIComponent(contractId)}`,
        },
        { label: t("positions.breadcrumb.current") },
      ]}
    >
      {config.data ? (
        <Editor
          key={`${config.data.documentId ?? "seed"}:${config.data.layoutVersion ?? 0}`}
          contractId={contractId}
          config={config.data}
        />
      ) : config.isError ? (
        <SigningError error={config.error} />
      ) : (
        <PageState
          kind={config.isError ? "error" : "loading"}
          onRetry={() => void config.refetch()}
        />
      )}
    </AppPage>
  );
}

interface EditorProps {
  contractId: string;
  config: SigningScreenConfig;
}

function Editor({ contractId, config }: EditorProps) {
  const user = useCurrentUser();
  const { t } = useTranslation("signing");
  config = {
    ...config,
    steps: config.steps.map((step) => ({
      ...step,
      signerName: signerDisplayName(step, user, t("btl.signerNameUnavailable")),
    })),
  };
  const navigate = useNavigate();
  const editor = useSlotEditor(contractId, config);
  const { boxes, looks, page, imageReady, save, reset } = editor;
  const {
    flags,
    hasNamedAreas,
    incompatible,
    unconfiguredPrinted,
    problems,
    canContinue,
  } = analyzeLayout(config, boxes, looks, imageReady);
  const view = useCanvasView({
    activeStep: editor.activeStep,
    page,
    currentPageHeight: pageHeightOf(config.previewPages, page),
    imageReady,
    focusRevision: editor.focusRevision,
    drag: editor.drag,
    incompatibleCount: incompatible.length,
    unconfiguredCount: unconfiguredPrinted.length,
  });
  const pageData = config.previewPages.find(
    (candidate) => candidate.pageNo === page,
  );

  return (
    <>
      <WizardStepper current="SIGN_POSITIONS" />
      <PositionsAlerts
        config={config}
        error={save.error ?? reset.error}
        scanNotice={pageData?.contentCheck === "MANUAL"}
        hasNamedAreas={hasNamedAreas}
        incompatible={incompatible}
        unconfiguredPrinted={unconfiguredPrinted}
        onCorrectSigners={() =>
          navigate(`/contracts/${encodeURIComponent(contractId)}`)
        }
      />
      <div
        className={cx(
          styles.layout,
          styles.layoutSplit,
          view.expanded && styles.layoutExpanded,
        )}
        ref={view.layoutRef}
        style={
          { "--editor-side-height": `${view.sideHeight}px` } as CSSProperties
        }
      >
        <SplitView
          storageKey="signature-positions"
          defaultStart="70%"
          minStart={480}
          maxStart="82%"
          minEnd={320}
          collapsible={false}
          start={
            <PositionsCanvasCard
              contractId={contractId}
              config={config}
              editor={editor}
              view={view}
              flags={flags}
            />
          }
          end={
            <PositionsSidebar
              contractId={contractId}
              config={config}
              editor={editor}
              flags={flags}
              problems={problems}
              canContinue={canContinue}
            />
          }
        />
      </div>
    </>
  );
}

export default withPermission(
  SignaturePositionsPage,
  "contracts:signature-slots",
);

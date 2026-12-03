import { type CSSProperties } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AppPage } from "@/shared/layout/AppPage";
import { withPermission } from "@/shared/auth/Can";
import { useCurrentUser } from "@/shared/auth/session";
import { signerDisplayName } from "../lib/signer-display-name";
import { Alert, Button } from "antd";
import { ContractSideLayout } from "@/shared/ui/ContractSideLayout";
import { SigningError } from "../components/SigningError";
import { SplitView } from "@/shared/ui/SplitView";
import { getSigningConfig, signingKeys } from "../api/signingConfig.api";
import { PageState } from "@/shared/ui/PageState";
import { WizardStepper } from "@/shared/ui/WizardStepper";
import { PositionsAlerts } from "../components/PositionsAlerts";
import { PositionsCanvasCard } from "../components/PositionsCanvasCard";
import { PositionsSidebar } from "../components/PositionsSidebar";
import { useCanvasView } from "../hooks/useCanvasView";
import { useSlotEditor } from "../hooks/useSlotEditor";
import { cx } from "../lib/helpers";
import { analyzeLayout, pageHeightOf } from "../lib/signature-layout";
import type { SigningConfig } from "../types";
import "../signingTokens.css";
import styles from "../components/SignaturePositions.module.css";

export function SignaturePositionsPage() {
  const { t } = useTranslation("signing");
  const contractId = useParams().contractId ?? "";
  const client = useQueryClient();
  const config = useQuery({
    queryKey: signingKeys.config(contractId),
    queryFn: () =>
      getSigningConfig(
        contractId,
        client.getQueryData<SigningConfig>(signingKeys.config(contractId))
          ?.documentId,
      ),
    staleTime: Infinity,
    retry: false,
  });

  return (
    <AppPage
      active="contracts"
      breadcrumb={[
        {
          label: t("btl.createSession"),
          to: `/signing/new?contract=${encodeURIComponent(contractId)}`,
        },
        { label: t("positions.breadcrumb.current") },
      ]}
    >
      {config.data ? (
        config.data.documentFrozen ? (
          <ContractSideLayout contractId={contractId}>
            <Alert type="info" title={t("btl.frozenLayout")} />
            <Link to={`/contracts/${encodeURIComponent(contractId)}/signing`}>
              <Button style={{ marginTop: 16 }}>{t("btl.openSequence")}</Button>
            </Link>
          </ContractSideLayout>
        ) : (
          <Editor
            key={`${config.data.documentId ?? "seed"}:${config.data.layoutVersion ?? 0}`}
            contractId={contractId}
            config={config.data}
          />
        )
      ) : config.isError ? (
        <SigningError error={config.error} />
      ) : (
        <PageState kind="loading" />
      )}
    </AppPage>
  );
}

interface EditorProps {
  contractId: string;
  config: SigningConfig;
}

function Editor({ contractId, config }: EditorProps) {
  const { t } = useTranslation("signing");
  const user = useCurrentUser();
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
      <Alert type="info" showIcon title={t("btl.manualPlacement")} />
      <WizardStepper current="SIGN_POSITIONS" />
      <PositionsAlerts
        config={config}
        error={save.error ?? reset.error}
        scanNotice={pageData?.contentCheck === "MANUAL"}
        hasNamedAreas={hasNamedAreas}
        incompatible={incompatible}
        unconfiguredPrinted={unconfiguredPrinted}
        onCorrectSigners={() =>
          navigate(`/contracts/new?draft=${encodeURIComponent(contractId)}`)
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

export default withPermission(SignaturePositionsPage, "signing:sign");

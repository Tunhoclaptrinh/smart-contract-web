import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Tooltip } from "antd";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router-dom";
import { usePermission, withPermission } from "@/shared/auth/Can";
import { useCurrentUser } from "@/shared/auth/session";
import { useDemoMode } from "@/shared/auth/useDemoMode";
import { AppPage } from "@/shared/layout/AppPage";
import { formatDateTime } from "@/shared/lib/format";
import { Money } from "@/shared/ui/Money";
import { PageState } from "@/shared/ui/PageState";
import { SideCard, SideSection } from "@/shared/ui/SidePanel";
import {
  correctSigningSession,
  errorCodeOf,
  generateContractDocument,
  getSigningOverview,
  signingKeys,
} from "../api";
import { ContractSideLayout } from "../components/ContractSideLayout";
import { SignatureVerificationResultPanel } from "../components/SignatureVerificationResultPanel";
import { SigningError } from "../components/SigningError";
import { WizardStepper } from "../components/WizardStepper";
import { useSignatureVerification } from "../hooks/useSignatureVerification";
import { signerDisplayName } from "../lib/signer-display-name";
import { cx } from "../lib/helpers";
import { toneClass } from "../lib/tone";
import type { FlowStepView } from "../api";
import type { SigningScreenOverview, SignStepView } from "../types";
import shared from "../components/shared.module.css";
import "../signingTokens.css";
import styles from "./SigningFlowPage.module.css";

type StepState = "MINE" | "CURRENT" | "WAITING" | "SIGNED";

function stepState(
  step: SignStepView,
  overview: SigningScreenOverview,
): StepState {
  if (step.status === "SIGNED") return "SIGNED";
  if (
    step.status === "WAITING" ||
    overview.sessionStatus === "CHANGES_REQUIRED"
  )
    return "WAITING";
  return overview.myStepNo === step.stepNo ? "MINE" : "CURRENT";
}

function SigningFlowScreen() {
  const { t } = useTranslation("signing");
  const contractId = useParams().contractId ?? "";
  const user = useCurrentUser();
  const canReadDirectory = usePermission("contracts:draft-write");
  const overview = useQuery({
    queryKey: signingKeys.overview(contractId, user.id),
    queryFn: () =>
      getSigningOverview(contractId, user.id, false, canReadDirectory),
    refetchIntervalInBackground: true,
    refetchInterval: (query) => {
      const data = query.state.data;
      return data?.contractState === "AGREED" ||
        data?.contractState === "SIGNING" ||
        data?.sessionStatus === "IN_PROGRESS"
        ? 5000
        : false;
    },
  });

  return (
    <AppPage
      active="executionTasks"
      breadcrumb={[
        { label: t("flow.breadcrumb.parent"), to: "/contracts" },
        {
          label: t("flow.breadcrumb.current", {
            code: overview.data?.contractCode ?? contractId,
          }),
        },
      ]}
    >
      {overview.data ? (
        <Flow
          contractId={contractId}
          overview={{
            ...overview.data,
            steps: overview.data.steps.map((step) => ({
              ...step,
              signerName: signerDisplayName(
                step,
                user,
                t("btl.signerNameUnavailable"),
              ),
            })),
          }}
        />
      ) : (
        <PageState
          kind={overview.isError ? "error" : "loading"}
          onRetry={() => void overview.refetch()}
        />
      )}
    </AppPage>
  );
}

export default withPermission(SigningFlowScreen, "signing:verify");

function Flow({
  contractId,
  overview,
}: {
  contractId: string;
  overview: SigningScreenOverview;
}) {
  const { t } = useTranslation("signing");
  const queryClient = useQueryClient();
  const hasCancelPermission = usePermission("signing:cancel");
  const canCancel = !overview.anySigned && hasCancelPermission;
  const canSign = usePermission("signing:sign");
  const canManageDocument = usePermission("documents:upload");
  const { steps } = overview;
  const allSigned =
    steps.length > 0 && steps.every((s) => s.status === "SIGNED");
  const effective = allSigned && overview.contractState === "ACTIVE";
  const verification = useSignatureVerification({
    contractId,
    enabled: effective && overview.sessionStatus === "COMPLETED",
    completedHash: overview.documentSha256,
  });
  const result = verification.data?.detail;
  const checking =
    verification.isFetching || result?.verificationStatus === "VERIFYING";
  const myTurn =
    overview.currentStepNo !== null &&
    overview.currentStepNo === overview.myStepNo;
  const currentSigner = steps.find(
    (step) => step.stepNo === overview.currentStepNo,
  );

  const correctSession = useMutation({
    mutationFn: async () => {
      if (!overview.sessionId) throw new Error("SIGNING_NOT_FOUND");
      const doc = await generateContractDocument(contractId);
      return correctSigningSession(overview.sessionId, doc.id);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: signingKeys.all });
    },
  });

  if (effective) {
    return (
      <ContractSideLayout
        contractId={contractId}
        nav={<WizardStepper current="EFFECTIVE" />}
      >
        {result ? (
          <>
            <SigningError error={result.verificationError} />
            <SignatureVerificationResultPanel
              contractId={contractId}
              result={result}
              checked={!checking}
              checking={checking}
            />
            {result.verificationError ? (
              <Button
                onClick={() => void verification.refetch()}
                loading={checking}
              >
                {t("common:common.retry")}
              </Button>
            ) : null}
          </>
        ) : (
          <PageState
            kind={verification.isError ? "error" : "loading"}
            onRetry={() => void verification.refetch()}
          />
        )}
      </ContractSideLayout>
    );
  }

  const changesRequired = overview.sessionStatus === "CHANGES_REQUIRED";
  const statusKey = allSigned
    ? "ACTIVATING"
    : changesRequired
      ? "CHANGES_REQUIRED"
      : "WAITING";

  return (
    <ContractSideLayout
      contractId={contractId}
      nav={<WizardStepper current="SIGN" />}
    >
      <SideCard>
        <SideSection
          title={
            <span className={styles.titleRow}>
              {overview.title}
              <span
                className={cx(
                  shared.pill,
                  styles.statusPill,
                  allSigned && styles.statusPillDone,
                )}
              >
                {t(`flow.status.${statusKey}`)}
              </span>
            </span>
          }
        >
          <div className={styles.meta}>
            {overview.supplierName} ·{" "}
            <Money value={overview.valueVnd} context="compact" />
          </div>
          {correctSession.error ? (
            <Alert
              type="error"
              showIcon
              style={{ marginTop: 10 }}
              title={t(`errors.${errorCodeOf(correctSession.error)}`, {
                defaultValue: t("errors.UNKNOWN"),
              })}
            />
          ) : null}
          {changesRequired ? (
            <Alert
              type="warning"
              showIcon
              style={{ marginTop: 10 }}
              title={t("errors.SIGNING_CHANGES_REQUIRED")}
              // Who carries on: the buyer remakes the document; everyone else waits for it.
              description={t(
                canSign && canManageDocument
                  ? "flow.changesRequired.yours"
                  : "flow.changesRequired.buyer",
              )}
              data-testid="changes-required"
            />
          ) : null}
          {overview.sourceContractMissing ? (
            <Alert type="warning" showIcon title={t("btl.legacySession")} />
          ) : null}
        </SideSection>

        <SideSection title={t("flow.sequence.title")}>
          {currentSigner && (
            <p className={styles.meta} data-testid="flow-current-signer">
              {t("mobileDevice.currentSigner", {
                name: currentSigner.signerName,
              })}
            </p>
          )}
          <ol className={styles.steps}>
            {steps.map((step) => (
              <StepItem key={step.stepNo} step={step} overview={overview} />
            ))}
          </ol>

          <div className={styles.footer}>
            {canCancel ? (
              <Tooltip title={t("unavailable.cancelRequest")}>
                <Button danger disabled className={styles.cancel}>
                  {t("flow.actions.cancelRequest")}
                </Button>
              </Tooltip>
            ) : null}
            <Link to="/contracts" className={shared.btnSecondary}>
              {t("flow.actions.later")}
            </Link>
            {allSigned ? null : changesRequired &&
              overview.sessionId &&
              canSign &&
              canManageDocument ? (
              <Button
                type="primary"
                loading={correctSession.isPending}
                disabled={overview.sourceContractMissing}
                onClick={() => correctSession.mutate()}
                data-testid="correct-signing-session"
              >
                {t("flow.actions.correctDocument")}
              </Button>
            ) : !overview.sessionId &&
              overview.canStartSession &&
              canSign &&
              canManageDocument ? (
              <Link
                to={`/contracts/${encodeURIComponent(contractId)}/sign-positions`}
                data-testid="start-signing-session"
                className={shared.btnPrimary}
              >
                {t("flow.actions.startSigning")}
              </Link>
            ) : myTurn && canSign ? (
              <Link
                to={`/contracts/${encodeURIComponent(contractId)}/signing/${overview.currentStepNo}`}
                className={shared.btnPrimary}
                data-testid="flow-sign-now"
              >
                {t("flow.actions.signNow")}
              </Link>
            ) : canSign && overview.sessionId ? (
              <Tooltip
                title={t(
                  overview.sourceContractMissing
                    ? "btl.legacySession"
                    : "btl.waitTurn",
                )}
              >
                <span>
                  <Button disabled data-testid="flow-sign-disabled">
                    {t("flow.actions.signNow")}
                  </Button>
                </span>
              </Tooltip>
            ) : null}
          </div>
        </SideSection>
      </SideCard>
    </ContractSideLayout>
  );
}

function StepItem({
  step,
  overview,
}: {
  step: SignStepView;
  overview: SigningScreenOverview;
}) {
  const { t } = useTranslation("signing");
  const { t: tc } = useTranslation("common");
  const demoMode = useDemoMode();
  const state = stepState(step, overview);
  const active = state === "MINE" || state === "CURRENT";
  const rejection = (step as FlowStepView).lastRejection;
  const role = step.signerRole
    ? tc(`roles.${step.signerRole}.name`)
    : t(`party.${step.party}`);

  return (
    <li
      className={cx(
        toneClass(step.stepNo),
        styles.step,
        active ? styles.stepActive : styles.stepIdle,
      )}
    >
      <span className={cx(styles.stepNumber, styles[`stepNumber${state}`])}>
        {step.stepNo}
      </span>
      <div className={styles.stepBody}>
        <div className={styles.stepHead}>
          <b>
            {t("flow.sequence.stepTitle", {
              party: t(`party.${step.party}`),
              person: step.signerName,
            })}
          </b>
          <span
            className={cx(
              shared.pill,
              styles.stepBadge,
              styles[`stepBadge${state}`],
            )}
          >
            {state === "WAITING" &&
            (!overview.sessionId ||
              overview.sessionStatus === "CHANGES_REQUIRED")
              ? t("flow.status.WAITING")
              : t(`flow.sequence.badge.${state}`, { stepNo: step.stepNo - 1 })}
          </span>
        </div>
        <div className={styles.stepNote}>
          {t("lite.stepSub", {
            title: step.signerTitle || role,
            organization: step.organizationName,
          })}
        </div>
        {rejection && overview.sessionStatus === "CHANGES_REQUIRED" ? (
          <div className={styles.stepNote} data-testid="step-rejection">
            <span className={cx(shared.pill, styles.stepBadge)}>
              {t("flow.sequence.rejected")}
            </span>{" "}
            {t("flow.sequence.rejectedAt", {
              dateTime: formatDateTime(rejection.at),
              reason: rejection.reason,
            })}
          </div>
        ) : null}
        {state === "SIGNED" ? (
          <div className={styles.stepNote}>
            {t("lite.stepSigned", {
              dateTime: step.signedAt ? formatDateTime(step.signedAt) : "",
              method: step.method ? t(`method.${step.method}.name`) : "",
            })}
          </div>
        ) : null}
        {active && demoMode && step.signerEmail ? (
          <div className={styles.stepAccount}>
            {t("flow.sequence.account", { email: step.signerEmail })}
          </div>
        ) : null}
      </div>
    </li>
  );
}

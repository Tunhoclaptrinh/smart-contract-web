import { ContractSideLayout } from "@/shared/ui/ContractSideLayout";
import { useQuery } from "@tanstack/react-query";
import { Alert, Button, Tooltip } from "antd";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router-dom";
import { AppPage } from "@/shared/layout/AppPage";
import { Can, withPermission } from "@/shared/auth/Can";
import { ApiError } from "@scw/api-client";
import { formatDateTime } from "@/shared/lib/format";
import { Money } from "@/shared/ui/Money";
import { getSigningSequence, signingKeys } from "../api/signingConfig.api";
import { SigningError } from "../components/SigningError";
import { PageState } from "@/shared/ui/PageState";
import { SideCard, SideSection } from "@/shared/ui/SidePanel";
import { WizardStepper } from "@/shared/ui/WizardStepper";
import { useCurrentUser } from "@/shared/auth/session";

import { cx } from "../lib/helpers";
import { toneClass } from "../lib/tone";
import type { SignStepView, SigningOverview } from "../types";
import shared from "../components/shared.module.css";
import "../signingTokens.css";
import styles from "./SigningFlowPage.module.css";

type StepState = "MINE" | "CURRENT" | "WAITING" | "SIGNED";

export function stepState(
  step: SignStepView,
  overview: SigningOverview,
): StepState {
  if (step.status === "SIGNED") return "SIGNED";
  if (step.status === "WAITING") return "WAITING";
  return overview.myStepNo === step.stepNo ? "MINE" : "CURRENT";
}

export function SigningFlowPage() {
  const { t } = useTranslation("signing");
  const contractId = useParams().contractId ?? "";
  const user = useCurrentUser();
  const overview = useQuery({
    queryKey: signingKeys.sequence(contractId, user.id),
    queryFn: () => getSigningSequence(contractId, user.id),
    retry: false,
    refetchInterval: (query) => (query.state.error ? false : 3000),
  });

  return (
    <AppPage
      active="signing"
      breadcrumb={[
        { label: t("flow.breadcrumb.parent"), to: "/contracts" },
        { label: t("flow.breadcrumb.current", { code: contractId }) },
      ]}
    >
      {overview.data ? (
        <Flow contractId={contractId} overview={overview.data} />
      ) : overview.isError ? (
        <>
          <SigningError error={overview.error} />
          {overview.error instanceof ApiError &&
          overview.error.code === "SIGNING_NOT_FOUND" ? (
            <Can permission="signing:sign">
              <Link
                to={`/signing/new?contract=${encodeURIComponent(contractId)}`}
              >
                <Button type="primary" style={{ marginTop: 16 }}>
                  {t("btl.createSession")}
                </Button>
              </Link>
            </Can>
          ) : (
            <Button
              style={{ marginTop: 16 }}
              onClick={() => void overview.refetch()}
            >
              {t("btl.refresh")}
            </Button>
          )}
        </>
      ) : (
        <PageState kind="loading" />
      )}
    </AppPage>
  );
}

function Flow({
  contractId,
  overview,
}: {
  contractId: string;
  overview: SigningOverview;
}) {
  const { t } = useTranslation("signing");
  const { steps } = overview;
  const allSigned = steps.every((step) => step.status === "SIGNED");
  const myTurn =
    overview.currentStepNo !== null &&
    overview.currentStepNo === overview.myStepNo;
  return (
    <ContractSideLayout
      contractId={contractId}
      nav={
        <WizardStepper
          current={overview.contractState === "ACTIVE" ? "EFFECTIVE" : "SIGN"}
        />
      }
    >
      {overview.sourceContractMissing ? (
        <Alert
          type="warning"
          showIcon
          title={t("btl.legacySession")}
          style={{ marginBottom: 16 }}
        />
      ) : null}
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
                {t(`flow.status.${allSigned ? "SIGNED" : "WAITING"}`)}
              </span>
            </span>
          }
        >
          <div className={styles.meta}>
            {overview.supplierName} ·{" "}
            <Money value={overview.valueVnd} context="full" />
          </div>
        </SideSection>

        <SideSection title={t("flow.sequence.title")}>
          <ol className={styles.steps}>
            {steps.map((step) => (
              <StepItem key={step.stepNo} step={step} overview={overview} />
            ))}
          </ol>

          <div className={styles.footer}>
            <Tooltip title={t("btl.cancelUnavailable")}>
              <span>
                <Button danger disabled>
                  {t("flow.actions.cancelRequest")}
                </Button>
              </span>
            </Tooltip>
            <Link to="/contracts" className={shared.btnSecondary}>
              {t("flow.actions.later")}
            </Link>
            {allSigned ? (
              <Link to={`/verify/${contractId}`} className={shared.btnPrimary}>
                {t("flow.actions.viewVerification")}
              </Link>
            ) : myTurn ? (
              <Link
                to={`/contracts/${contractId}/signing/${overview.currentStepNo}`}
                className={shared.btnPrimary}
              >
                {t("flow.actions.signNow")}
              </Link>
            ) : (
              <Tooltip
                title={t(
                  overview.sourceContractMissing
                    ? "btl.legacySession"
                    : "btl.waitTurn",
                )}
              >
                <span>
                  <Button type="primary" disabled>
                    {t("flow.actions.signNow")}
                  </Button>
                </span>
              </Tooltip>
            )}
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
  overview: SigningOverview;
}) {
  const { t } = useTranslation("signing");
  const { t: tc } = useTranslation("common");
  const demoMode = false;
  const state = stepState(step, overview);
  const active = state === "MINE" || state === "CURRENT";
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
            {t(`flow.sequence.badge.${state}`, { stepNo: step.stepNo - 1 })}
          </span>
        </div>
        <div className={styles.stepNote}>
          {t("lite.stepSub", {
            title: step.signerTitle || role,
            organization: step.organizationName,
          })}
        </div>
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

export default withPermission(SigningFlowPage, "signing:verify");

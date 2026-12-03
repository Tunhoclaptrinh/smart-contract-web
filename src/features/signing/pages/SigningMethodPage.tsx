import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Checkbox, Tag, Tooltip } from "antd";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useCurrentUser } from "@/shared/auth/session";
import { withPermission } from "@/shared/auth/Can";
import { AppPage } from "@/shared/layout/AppPage";
import { ContractSideLayout } from "@/shared/ui/ContractSideLayout";
import { SignaturePlacementPreview } from "@/shared/ui/SignaturePlacementPreview";
import { PageState } from "@/shared/ui/PageState";
import { getSigningOverview, signingKeys } from "../api/signingConfig.api";
import { getDeviceChallenge, newSigningOperationKey, signStep } from "../api";
import { RemoteWaiting } from "../components/RemoteWaiting";
import { SigningSubject } from "../components/SigningSubject";
import { SigningDeviceDock } from "../device/SigningDeviceDock";
import { SigningError } from "../components/SigningError";
import { canSignStep } from "../lib/ui";
import { cx } from "../lib/helpers";
import { SIGN_METHODS } from "../lib/methods";
import type { SignMethod, SigningOverview } from "../types";
import type { SigningSession } from "../transport";
import shared from "../components/shared.module.css";
import styles from "./SigningMethodPage.module.css";
import "../signingTokens.css";

export function SigningMethodPage() {
  const { t } = useTranslation("signing");
  const { contractId = "", stepNo = "" } = useParams();
  const user = useCurrentUser();
  const overview = useQuery({
    queryKey: signingKeys.overview(contractId, user.id),
    queryFn: () => getSigningOverview(contractId, user.id),
    refetchInterval: 3000,
  });
  return (
    <AppPage
      active="signing"
      breadcrumb={[
        {
          label: t("flow.breadcrumb.current", { code: contractId }),
          to: `/contracts/${encodeURIComponent(contractId)}/signing`,
        },
        { label: t("signMethod.breadcrumb.current", { stepNo }) },
      ]}
    >
      {overview.data ? (
        <MethodSelection
          key={`${overview.data.session.id}:${stepNo}`}
          overview={overview.data}
          stepNo={Number(stepNo)}
          userId={user.id}
        />
      ) : overview.isError ? (
        <SigningError error={overview.error} />
      ) : (
        <PageState kind="loading" />
      )}
    </AppPage>
  );
}

function MethodSelection({
  overview,
  stepNo,
  userId,
}: {
  overview: SigningOverview & { session: SigningSession };
  stepNo: number;
  userId: string;
}) {
  const { t } = useTranslation("signing");
  const navigate = useNavigate();
  const client = useQueryClient();
  const [selected, setSelected] = useState<SignMethod>(
    overview.lastMethod === "IMAGE" ? "USB_TOKEN" : overview.lastMethod,
  );
  const [deviceApproval, setDeviceApproval] = useState(false);
  const [pending, setPending] = useState(false);
  const operation = useRef<{ input: string; key: string } | null>(null);
  const session = overview.session;
  const step = session.steps.find((candidate) => candidate.stepNo === stepNo);
  const allowed =
    !overview.sourceContractMissing && canSignStep(session, stepNo, userId);
  const challenge = useQuery({
    queryKey: ["signing", "method-challenge", session.id, stepNo],
    queryFn: () => getDeviceChallenge(session.id, stepNo),
    enabled: pending && deviceApproval && allowed,
    retry: false,
    refetchInterval: pending && allowed ? 3000 : false,
  });
  useEffect(() => {
    if (pending && step?.status === "SIGNED")
      void navigate(`/verify/${encodeURIComponent(session.contractId)}`);
  }, [pending, step?.status, session.contractId, navigate]);
  const sign = useMutation({
    mutationFn: () => {
      const input = {
        method: selected,
        documentSha256: session.documentSha256,
        deviceApproval,
      };
      const serialized = JSON.stringify(input);
      if (operation.current?.input !== serialized)
        operation.current = {
          input: serialized,
          key: newSigningOperationKey(),
        };
      return signStep(session.id, stepNo, input, operation.current.key);
    },
    onSuccess: async (result) => {
      setPending(result.status === "PENDING_PROVIDER");
      await client.invalidateQueries({ queryKey: ["signing"] });
      if (result.status === "SIGNED")
        void navigate(
          `/contracts/${encodeURIComponent(session.contractId)}/signing`,
        );
    },
  });
  const sequencePath = `/contracts/${encodeURIComponent(session.contractId)}/signing`;
  return (
    <ContractSideLayout contractId={session.contractId}>
      {step && !overview.sourceContractMissing ? (
        <SigningDeviceDock
          sessionId={session.id}
          stepNo={stepNo}
          pending={pending && allowed && deviceApproval}
        />
      ) : null}
      <div className={styles.titleRow}>
        <h2>{t("signMethod.title", { code: session.contractId })}</h2>
        <span className={cx(shared.pill, styles.stepChip)}>
          {t("signMethod.stepChip", {
            stepNo,
            total: session.steps.length,
            party: step ? t(`party.${step.party}`) : "",
          })}
        </span>
        <Tooltip title={t("localProof.notice")}>
          <Tag className={styles.modeTag}>{t("lite.simulatedTag")}</Tag>
        </Tooltip>
      </div>
      <div className={styles.layout}>
        {pending && allowed ? (
          <RemoteWaiting
            method={selected}
            hash={session.documentSha256}
            code={challenge.data?.code}
            expiresAt={challenge.data?.expiresAt}
            devicePath={
              deviceApproval
                ? `/device?session=${encodeURIComponent(session.id)}&step=${stepNo}`
                : undefined
            }
            error={<SigningError error={challenge.error} />}
          />
        ) : (
          <section className={cx(shared.card, styles.methods)}>
            <h2>{t("signMethod.methods.title")}</h2>
            <div
              className={styles.methodList}
              role="radiogroup"
              aria-label={t("signMethod.methods.label")}
            >
              {SIGN_METHODS.filter(
                (method) =>
                  method !== "IMAGE" ||
                  (!session.digitalSignatureRequired &&
                    stepNo !== session.steps.length),
              ).map((method) => (
                <MethodCard
                  key={method}
                  method={method}
                  lastUsed={session.steps.some(
                    (item) =>
                      item.signerUserId === userId && item.method === method,
                  )}
                  selected={selected === method}
                  onSelect={() => {
                    if (!pending) setSelected(method);
                  }}
                />
              ))}
            </div>
            <Checkbox
              checked={deviceApproval}
              disabled={pending || selected === "IMAGE"}
              onChange={(event) => setDeviceApproval(event.target.checked)}
            >
              {t("btl.deviceApproval")}
            </Checkbox>
            <Alert type="info" showIcon title={t("btl.deviceHint")} />
            <SigningError error={sign.error} />
            {!allowed ? (
              <Alert
                type="info"
                title={t(
                  overview.sourceContractMissing
                    ? "btl.legacySession"
                    : step?.status === "SIGNED"
                      ? "btl.alreadySigned"
                      : "btl.waitTurn",
                )}
              />
            ) : null}
            <SignaturePlacementPreview config={overview} stepNo={stepNo} />
            <SigningSubject session={session} />
            <div className={styles.footer}>
              <Link to={sequencePath} className={shared.btnSecondary}>
                {t("signMethod.actions.back")}
              </Link>
              <Tooltip title={!allowed ? t("btl.waitTurn") : undefined}>
                <span>
                  <Button
                    color="green"
                    variant="solid"
                    loading={sign.isPending}
                    disabled={!allowed || pending}
                    onClick={() => sign.mutate()}
                    data-testid="sign-now"
                  >
                    {t("lite.signNow")}
                  </Button>
                </span>
              </Tooltip>
            </div>
          </section>
        )}
      </div>
    </ContractSideLayout>
  );
}

function MethodCard({
  method,
  lastUsed,
  selected,
  onSelect,
}: {
  method: SignMethod;
  lastUsed: boolean;
  selected: boolean;
  onSelect: () => void;
}) {
  const { t } = useTranslation("signing");
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      className={cx(styles.method, selected && styles.methodOn)}
      onClick={onSelect}
    >
      <span className={styles.radio} aria-hidden="true" />
      <span className={styles.methodBody}>
        <span className={styles.methodName}>
          <b>{t(`method.${method}.name`)}</b>
          {lastUsed ? (
            <span className={cx(shared.pill, styles.lastUsed)}>
              {t("signMethod.methods.lastUsed")}
            </span>
          ) : null}
        </span>
        <span className={styles.methodDescription}>
          {t(`lite.methodHint.${method}`)}
        </span>
      </span>
    </button>
  );
}
export default withPermission(SigningMethodPage, "signing:sign");

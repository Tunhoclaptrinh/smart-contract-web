import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Modal, Tag, Tooltip, Input } from "antd";
import { ContractSigningDeviceDock } from "../device/ContractSigningDeviceDock";
import { SigningError } from "../components/SigningError";
import { useTranslation } from "react-i18next";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { withPermission } from "@/shared/auth/Can";
import { useCurrentUser } from "@/shared/auth/session";
import { AppPage } from "@/shared/layout/AppPage";
import { PageState } from "@/shared/ui/PageState";
import {
  createSigningSession,
  errorCodeOf,
  getSigningOverview,
  getSigningRequest,
  rejectSigningStep,
  signSigningStep,
  signingKeys,
} from "../api";
import { ContractSideLayout } from "../components/ContractSideLayout";
import { RemoteWaiting } from "../components/RemoteWaiting";
import { SignaturePlacementPreview } from "../components/SignaturePlacementPreview";
import { SigningSubject } from "../components/SigningSubject";
import { cx } from "../lib/helpers";
import { SIGN_METHODS } from "../lib/methods";
import { signerDisplayName } from "../lib/signer-display-name";
import type {
  SigningRequest,
  SigningScreenOverview,
  SignMethod,
} from "../types";
import shared from "../components/shared.module.css";
import "../signingTokens.css";
import styles from "./SigningMethodPage.module.css";

function SigningMethodPage() {
  const { t } = useTranslation("signing");
  const params = useParams();
  const contractId = params.contractId ?? "";
  const stepNo = Number(params.stepNo);
  const user = useCurrentUser();
  const overview = useQuery({
    queryKey: signingKeys.overview(contractId, user.id),
    queryFn: () => getSigningOverview(contractId, user.id),
  });

  return (
    <AppPage
      active="executionTasks"
      breadcrumb={[
        {
          label: t("flow.breadcrumb.current", {
            code: overview.data?.contractCode ?? contractId,
          }),
          to: `/contracts/${encodeURIComponent(contractId)}/signing`,
        },
        { label: t("signMethod.breadcrumb.current", { stepNo }) },
      ]}
    >
      {overview.data ? (
        <MethodSelection
          contractId={contractId}
          stepNo={stepNo}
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
          userId={user.id}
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

interface MethodSelectionProps {
  contractId: string;
  stepNo: number;
  overview: SigningScreenOverview;
  userId: string;
}

function MethodSelection({
  contractId,
  stepNo,
  overview,
  userId,
}: MethodSelectionProps) {
  const { t } = useTranslation("signing");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const step = overview.steps.find((candidate) => candidate.stepNo === stepNo);
  const [selected, setSelected] = useState<SignMethod>(
    overview.digitalSignatureRequired && overview.lastMethod === "IMAGE"
      ? "VNPT_SMARTCA"
      : overview.lastMethod,
  );
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [createdSessionId, setCreatedSessionId] = useState<string>();
  const [deviceOpen, setDeviceOpen] = useState(false);
  const completed = useRef(false);
  const sessionId = overview.sessionId ?? createdSessionId;
  const turnIsOpen =
    step?.status === "CURRENT" &&
    overview.myStepNo === stepNo &&
    overview.currentStepNo === stepNo &&
    overview.sessionStatus === "IN_PROGRESS";

  const pollRequest = useQuery({
    queryKey: [...signingKeys.request(sessionId ?? "", stepNo), userId],
    queryFn: () => getSigningRequest(sessionId!, stepNo),
    enabled: Boolean(sessionId) && turnIsOpen,
    refetchInterval: (query) =>
      query.state.data?.status === "PENDING" ? 3000 : false,
  });

  const current = pollRequest.data;
  const waiting = current?.status === "PENDING" && Boolean(current.remote);
  const sequencePath = `/contracts/${encodeURIComponent(contractId)}/signing`;
  const verificationPath = `/verify/${encodeURIComponent(contractId)}`;
  const nextPath = overview.steps.some(
    (candidate) => candidate.stepNo > stepNo && candidate.status !== "SIGNED",
  )
    ? sequencePath
    : verificationPath;

  useEffect(() => {
    if (current?.status !== "COMPLETED" || completed.current) return;
    completed.current = true;
    void navigate(nextPath);
    void queryClient.invalidateQueries({
      queryKey: ["pending-task-count", userId],
    });
    void queryClient.invalidateQueries({ queryKey: ["signing"] });
  }, [current?.status, nextPath, navigate, queryClient, userId]);

  const operationKeys = useRef(new Map<string, string>());
  const sign = useMutation({
    mutationFn: async () => {
      const targetSessionId =
        sessionId ??
        (
          await createSigningSession({
            contractId,
            documentId: overview.documentId,
            digitalSignatureRequired: overview.digitalSignatureRequired,
          })
        ).id;
      const identity = JSON.stringify([
        targetSessionId,
        stepNo,
        selected,
        overview.documentSha256,
      ]);
      let operationKey = operationKeys.current.get(identity);
      if (!operationKey) {
        operationKey = crypto.randomUUID();
        operationKeys.current.set(identity, operationKey);
      }
      const result = await signSigningStep({
        sessionId: targetSessionId,
        stepNo,
        method: selected,
        documentSha256: overview.documentSha256,
        deviceApproval: selected !== "IMAGE",
        operationKey,
      });
      if (result.status === "SIGNED") {
        const nextPending = result.session.steps.some(
          (s) => s.status !== "SIGNED",
        );
        return { kind: "SIGNED" as const, nextPending };
      }
      const nextRequest: SigningRequest = {
        id: result.requestId,
        contractCode: overview.contractCode,
        stepNo,
        method: selected,
        status: "PENDING",
        code: "",
        sentAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
        autoConfirmAt: null,
        remote: true,
        channel: selected === "USB_TOKEN" ? "USB_TOKEN" : "MOBILE_APP",
        transactionId: result.transactionId ?? result.requestId,
        hash: overview.documentSha256 ?? null,
        failure: null,
      };
      return {
        kind: "PENDING_PROVIDER" as const,
        sessionId: targetSessionId,
        request: nextRequest,
      };
    },
    onSuccess: (outcome) => {
      if (outcome.kind === "SIGNED") {
        completed.current = true;
        void queryClient.invalidateQueries({
          queryKey: ["pending-task-count", userId],
        });
        void navigate(
          outcome.nextPending
            ? `/contracts/${encodeURIComponent(contractId)}/signing`
            : `/verify/${encodeURIComponent(contractId)}`,
        );
      } else {
        setCreatedSessionId(outcome.sessionId);
        queryClient.setQueryData(
          [...signingKeys.request(outcome.sessionId, stepNo), userId],
          outcome.request,
        );
      }
      void queryClient.invalidateQueries({ queryKey: ["signing"] });
    },
  });

  const reject = useMutation({
    mutationFn: async () => {
      if (!overview.sessionId) throw new Error("SIGNING_NOT_FOUND");
      return rejectSigningStep(overview.sessionId, stepNo, rejectReason.trim());
    },
    onSuccess: () => {
      setRejectOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["signing"] });
      void navigate(`/contracts/${encodeURIComponent(contractId)}/signing`);
    },
  });

  if (!step) return <Navigate to={sequencePath} replace />;
  if (step.status === "SIGNED" && overview.myStepNo === stepNo) {
    return (
      <Navigate
        to={
          waiting || current?.status === "COMPLETED"
            ? nextPath
            : verificationPath
        }
        replace
      />
    );
  }
  if (!turnIsOpen && !completed.current && current?.status !== "COMPLETED") {
    return <Navigate to={sequencePath} replace />;
  }

  const errorCode = sign.error ? errorCodeOf(sign.error) : null;

  return (
    <ContractSideLayout contractId={contractId}>
      <div className={styles.titleRow}>
        <h2>{t("signMethod.title", { code: overview.contractCode })}</h2>
        <span className={cx(shared.pill, styles.stepChip)}>
          {t("signMethod.stepChip", {
            stepNo,
            total: overview.steps.length,
            party: t(`party.${step.party}`),
          })}
        </span>
        <Tooltip
          title={t(
            overview.simulated
              ? "localProof.notice"
              : "localProof.bridgeNotice",
          )}
        >
          <Tag
            variant="filled"
            className={styles.modeTag}
            tabIndex={0}
            data-testid="signing-mode-tag"
          >
            {t(overview.simulated ? "lite.simulatedTag" : "lite.serviceTag")}
          </Tag>
        </Tooltip>
      </div>

      <SigningError error={pollRequest.error} />
      <div className={styles.layout}>
        {waiting && current ? (
          <RemoteWaiting
            request={current}
            onOpenDevice={() => setDeviceOpen(true)}
          />
        ) : (
          <section className={cx(shared.card, styles.methods)}>
            {current?.remote &&
            ["REJECTED", "EXPIRED", "CANCELLED"].includes(current.status) ? (
              <Alert
                type={
                  current.status === "CANCELLED" && !current.failure
                    ? "info"
                    : "warning"
                }
                showIcon
                title={t(
                  current.failure
                    ? "remote.ended.FAILED"
                    : `remote.ended.${current.status}`,
                )}
                data-testid="remote-ended"
              />
            ) : null}
            <h2>{t("signMethod.methods.title")}</h2>
            <div
              className={styles.methodList}
              role="radiogroup"
              aria-label={t("signMethod.methods.label")}
            >
              {SIGN_METHODS.filter(
                (method) =>
                  !(method === "IMAGE" && overview.digitalSignatureRequired),
              ).map((method) => (
                <MethodCard
                  key={method}
                  method={method}
                  lastUsed={overview.lastMethod === method}
                  selected={selected === method}
                  onSelect={() => setSelected(method)}
                />
              ))}
            </div>
            {errorCode ? (
              <p role="alert" className={styles.error}>
                {t(`errors.${errorCode}`, {
                  defaultValue: t("errors.UNKNOWN"),
                })}
              </p>
            ) : null}
            <SignaturePlacementPreview config={overview} stepNo={step.stepNo} />
            <SigningSubject overview={overview} />
            <div className={styles.footer}>
              {stepNo >= 2 && overview.sessionId ? (
                <Button
                  danger
                  onClick={() => setRejectOpen(true)}
                  data-testid="signing-reject-open"
                >
                  {t("device.actions.reject")}
                </Button>
              ) : null}
              <Link to={sequencePath} className={shared.btnSecondary}>
                {t("signMethod.actions.back")}
              </Link>
              <Button
                color="green"
                variant="solid"
                loading={sign.isPending}
                disabled={
                  selected === "IMAGE" && overview.digitalSignatureRequired
                }
                onClick={() => {
                  if (current && current.status !== "PENDING")
                    operationKeys.current.clear();
                  setDeviceOpen(false);
                  sign.mutate();
                }}
                data-testid="sign-now"
              >
                {t(selected === "IMAGE" ? "lite.signNow" : "remote.send")}
              </Button>
            </div>
          </section>
        )}
      </div>

      <Modal
        open={rejectOpen}
        title={t("rejectModal.title")}
        okText={t("device.actions.reject")}
        okButtonProps={{
          danger: true,
          disabled: !rejectReason.trim(),
          loading: reject.isPending,
          "data-testid": "signing-reject-confirm",
        }}
        cancelText={t("positions.preview.back")}
        onOk={() => reject.mutate()}
        onCancel={() => setRejectOpen(false)}
        destroyOnHidden
      >
        <Input.TextArea
          rows={3}
          value={rejectReason}
          onChange={(e) => setRejectReason(e.target.value)}
          placeholder={t("rejectModal.placeholder")}
          data-testid="signing-reject-reason"
        />
      </Modal>
      {sessionId ? (
        <ContractSigningDeviceDock
          sessionId={sessionId}
          stepNo={stepNo}
          pending={waiting}
          open={deviceOpen}
          onOpenChange={setDeviceOpen}
        />
      ) : null}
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

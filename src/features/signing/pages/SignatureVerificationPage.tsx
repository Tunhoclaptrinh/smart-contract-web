import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Alert, Button, Select, Tooltip, Typography } from "antd";
import { SearchOutlined, UploadOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router-dom";
import { withPermission } from "@/shared/auth/Can";
import { AppPage } from "@/shared/layout/AppPage";
import { PageState } from "@/shared/ui/PageState";
import { SideCard, SideSection } from "@/shared/ui/SidePanel";
import { getVerification, listSigningSessions, signingKeys } from "../api";
import { ContractSideLayout } from "../components/ContractSideLayout";
import { SignatureVerificationResultPanel } from "../components/SignatureVerificationResultPanel";
import { useSignatureVerification } from "../hooks/useSignatureVerification";
import { cx } from "../lib/helpers";
import { SigningError } from "../components/SigningError";
import "../signingTokens.css";
import styles from "./SignatureVerificationPage.module.css";

function SignatureVerificationScreen() {
  const { t } = useTranslation("signing");
  const navigate = useNavigate();
  const routeId = useParams().contractId;
  const contractId = routeId ?? "";
  const round = useRef(0);
  const [file, setFile] = useState<File>();
  const [request, setRequest] = useState<{
    round: number;
    contractId: string;
    file?: File;
  }>();
  const activeRequest =
    request?.file === file && request?.contractId === contractId
      ? request
      : undefined;
  const list = useQuery({
    queryKey: signingKeys.list(),
    queryFn: ({ signal }) => listSigningSessions(signal),
  });
  const sessions =
    list.data?.filter((session) => session.status === "COMPLETED") ?? [];
  const contract = useQuery({
    queryKey: [...signingKeys.verification(contractId), "overview"],
    queryFn: () =>
      getVerification(contractId, undefined, undefined, { inspectOnly: true }),
    enabled: !!routeId && !file,
    refetchInterval: (query) =>
      query.state.data?.sessionStatus === "IN_PROGRESS" ? 3000 : false,
  });
  const autoVerify = !file && contract.data?.sessionStatus === "COMPLETED";
  const verification = useSignatureVerification({
    contractId,
    enabled: autoVerify || !!activeRequest,
    completedHash: autoVerify ? contract.data?.documentSha256 : undefined,
    file,
    round: activeRequest?.round,
  });
  const { checkedFile, detail } = verification.data ?? {};
  const checkedDocumentHash =
    checkedFile?.documentSha256 ?? checkedFile?.sha256;
  const fileMismatch = !!(
    checkedDocumentHash &&
    detail &&
    checkedDocumentHash !== detail.documentSha256
  );
  const result = fileMismatch
    ? undefined
    : (detail ?? (file ? undefined : contract.data));
  const checking =
    (autoVerify || !!activeRequest) &&
    (verification.isFetching || detail?.verificationStatus === "VERIFYING");
  const retryAutoVerification =
    autoVerify && !!(verification.error ?? detail?.verificationError);
  const selectedContract = checkedFile?.contractId ?? contractId;

  return (
    <AppPage
      active="verify"
      breadcrumb={[
        { label: t("verify.breadcrumb.parent"), to: "/contracts" },
        {
          label:
            result || (!file && routeId)
              ? t("verify.breadcrumb.current", {
                  code: result?.contractCode ?? contractId,
                })
              : t("verify.breadcrumb.index"),
        },
      ]}
    >
      <div className={styles.methods}>
        <div className={styles.search}>
          <Select
            aria-label={t("verify.pick")}
            size="large"
            showSearch
            optionFilterProp="label"
            className={styles.contractSelect}
            prefix={<SearchOutlined aria-hidden />}
            placeholder={t("verify.searchPlaceholder")}
            loading={list.isPending}
            notFoundContent={t("verify.empty")}
            value={file ? undefined : routeId}
            onSelect={(id: string) => {
              setRequest(undefined);
              setFile(undefined);
              navigate(`/verify/${encodeURIComponent(id)}`);
            }}
            options={sessions.map((s) => ({
              value: s.contractId,
              label: `${s.title} (${s.contractCode || s.contractId})`,
            }))}
            data-testid="verify-contract"
          />
          <SigningError error={list.error} />
        </div>
        <FilePicker
          onFile={(selected) => {
            setRequest(undefined);
            setFile(selected);
          }}
        />
      </div>
      {file || result ? (
        <>
          <ContractSideLayout
            contractId={selectedContract}
            documentPreview={file && <SelectedPdfPreview file={file} />}
          >
            <SigningError
              error={verification.error ?? result?.verificationError}
            />
            {fileMismatch && (
              <Alert
                type="warning"
                showIcon
                title={t("verify.check.versionMismatch")}
              />
            )}
            {result ? (
              <SignatureVerificationResultPanel
                contractId={selectedContract}
                result={result}
                checked={!!detail && !checking}
                checking={checking}
              />
            ) : (
              <SideCard>
                <SideSection title={t("verify.signatures.title")}>
                  {checking ? (
                    <span role="status">{t("verify.check.checking")}</span>
                  ) : checkedFile && !fileMismatch ? (
                    <Alert
                      type={
                        checkedFile.outcome === "INVALID" ? "error" : "warning"
                      }
                      showIcon
                      title={t(
                        checkedFile.outcome === "VALID"
                          ? "verify.check.noContractMatch"
                          : `verify.check.result.${checkedFile.outcome}`,
                      )}
                    />
                  ) : !verification.isError && !fileMismatch ? (
                    <Typography.Text type="secondary">
                      {t("verify.check.awaiting")}
                    </Typography.Text>
                  ) : null}
                </SideSection>
              </SideCard>
            )}
          </ContractSideLayout>
          {(!autoVerify || retryAutoVerification) && (
            <div className={styles.verifyActions}>
              <Button
                type="primary"
                loading={checking}
                onClick={() =>
                  setRequest({ round: ++round.current, contractId, file })
                }
              >
                {retryAutoVerification
                  ? t("common:common.retry")
                  : t("btl.runVerification")}
              </Button>
            </div>
          )}
        </>
      ) : routeId ? (
        <PageState
          kind={contract.isError ? "error" : "loading"}
          onRetry={() => void contract.refetch()}
        />
      ) : null}
    </AppPage>
  );
}

export default withPermission(SignatureVerificationScreen, "signing:verify");

function FilePicker({ onFile }: { onFile: (file: File) => void }) {
  const { t } = useTranslation("signing");
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept=".pdf,application/pdf"
        hidden
        aria-label={t("verify.check.aria")}
        onChange={(event) => {
          const [file] = event.target.files ?? [];
          if (file) onFile(file);
          event.target.value = "";
        }}
      />
      <Tooltip title={t("verify.check.dropzone")} trigger={["hover", "focus"]}>
        <Button
          size="large"
          color="primary"
          variant="outlined"
          icon={<UploadOutlined aria-hidden />}
          className={cx(styles.dropzone, dragging && styles.dropzoneOn)}
          onClick={() => input.current?.click()}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            const [file] = event.dataTransfer.files;
            if (file) onFile(file);
          }}
        >
          {t("verify.check.chooseFile")}
        </Button>
      </Tooltip>
    </>
  );
}

function SelectedPdfPreview({ file }: { file: File }) {
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const preview = frame.current;
    if (!preview || typeof URL.createObjectURL !== "function") return;
    const url = URL.createObjectURL(
      new Blob([file], { type: "application/pdf" }),
    );
    preview.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);

  return (
    <section>
      <Typography.Text strong>{file.name}</Typography.Text>
      <iframe ref={frame} title={file.name} className={styles.pdfFrame} />
    </section>
  );
}

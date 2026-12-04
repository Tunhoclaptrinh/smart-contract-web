import {
  tv4DependencyFixtures,
  tv4WorkflowDemo,
} from "../lib/dependencyFixtures";
import { MockContractPreview } from "./MockContractPreview";
import { UnavailablePanel } from "./UnavailablePanel";
import { useRef } from "react";
import styles from "./ContractPreviewPane.module.css";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Alert, Button, Space, Spin, Tag, Tooltip, Typography } from "antd";
import { DownloadOutlined, EditOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { downloadBlob } from "@scw/ui";
import type { SignMethod, SignStepStatus, Side } from "@scw/contracts";
import { platform } from "@/shared/api/platform";
import { useCurrentUser } from "@/shared/auth/session";
import { usePermission } from "@/shared/auth/Can";
import { formatDateTime } from "@/shared/lib/format";
import { downloadDocumentContent } from "@/features/signing/api";
import { openSigningPdf } from "@/features/signing/lib/pdf";
import { PdfPageImage as SigningPdfPage } from "@/features/signing/components/PdfPageImage";
import { signedContractDocumentQuery } from "../api";
import { PendingSignatureSlot, SignedMark } from "./DemoSignatureMarks";
import { PdfPageImage } from "./PdfPageImage";

/** Response of GET /contract-files/:code/view. */
interface ContractView {
  document: { id: string; name: string; simulated: boolean };
  pages: Array<{ pageNo: number; width: number; height: number }>;
  marks: Array<{
    stepNo: number;
    party: Side;
    signerName: string;
    organizationName: string;
    status: SignStepStatus;
    signedAt: string | null;
    method: SignMethod | null;
    /** The signed-in user signs this step. */
    mine: boolean;
    page: number;
    x: number;
    y: number;
    w: number;
    h: number;
  }>;
}

const percent = (value: number, of: number) => `${(value / of) * 100}%`;

async function pdfPages(id: string, signal: AbortSignal) {
  const pdf = await openSigningPdf(id, signal);
  try {
    return await Promise.all(
      Array.from({ length: pdf.numPages }, async (_, index) => {
        const pageNo = index + 1;
        const { width, height } = (await pdf.getPage(pageNo)).getViewport({
          scale: 1,
        });
        return { pageNo, width, height };
      }),
    );
  } finally {
    await pdf.loadingTask.destroy();
  }
}

/**
 * The contract document beside an action: every page as an image, with demo signatures and seals
 * drawn over the signing areas by signing state. When it is the signed-in user's turn, their own box
 * shows a faded preview of their signature and seal. Drawing never changes the stored file.
 */
export function ContractPreviewPane({ contractId }: { contractId: string }) {
  const { t } = useTranslation("common");
  const { t: ts } = useTranslation("signing");
  const user = useCurrentUser();
  const canRead = usePermission("documents:read");
  const canDownload = usePermission("documents:download");
  const pagesRef = useRef<HTMLDivElement>(null);
  const view = useQuery({
    queryKey: ["contract-view", user.id, contractId],
    enabled: tv4DependencyFixtures,
    queryFn: () =>
      platform.get<ContractView>(
        `/contract-files/${encodeURIComponent(contractId)}/view`,
      ),
  });
  const signed = useQuery({
    ...signedContractDocumentQuery(contractId, user.id),
    enabled: canRead && canDownload && !tv4DependencyFixtures,
  });
  const documentId =
    signed.data?.document.kind === "PDF" ? signed.data.document.id : undefined;
  const pages = useQuery({
    queryKey: ["execution-contract-pdf", user.id, documentId],
    enabled: !!documentId,
    queryFn: ({ signal }) => pdfPages(documentId!, signal),
  });
  const download = useMutation({
    mutationFn: async (document: ContractView["document"]) =>
      downloadBlob(
        tv4DependencyFixtures
          ? await platform.download(
              `/contract-files/${encodeURIComponent(contractId)}/${encodeURIComponent(document.id)}/download`,
            )
          : await downloadDocumentContent(document.id),
        document.name,
      ),
  });
  const live = signed.data;
  const pageSizes = pages.data ?? [];
  const marks = live?.session.steps.flatMap((step) => {
    const position = (
      live.document.signaturePositions ?? live.session.signaturePositions
    )?.find((item) => item.signerUserId === step.signerUserId);
    const page = pageSizes.find((item) => item.pageNo === position?.page);
    if (!position || !page) return [];
    const parties = live.session.contractSnapshot?.parties;
    return [
      {
        ...step,
        organizationName:
          (step.party === "BUYER"
            ? parties?.buyer?.name
            : parties?.supplier?.name) ?? step.organizationId,
        mine: step.signerUserId === user.id,
        page: position.page,
        x: position.x * page.width,
        y: position.y * page.height,
        w: position.width * page.width,
        h: position.height * page.height,
      },
    ];
  });
  const data: ContractView | undefined = tv4DependencyFixtures
    ? view.data
    : live
      ? {
          document: {
            ...live.document,
            simulated: live.session.steps.some(
              (step) => step.proof?.provider === "LOCAL_ED25519",
            ),
          },
          pages: pageSizes,
          marks: marks ?? [],
        }
      : undefined;
  const loading = tv4DependencyFixtures
    ? view.isPending
    : signed.isLoading || (!!documentId && pages.isPending);
  const signingPage = data?.marks[0]?.page;
  const caption = (mark: ContractView["marks"][number]) =>
    mark.method === "IMAGE"
      ? t("contractPane.imageCaption", {
          at: mark.signedAt ? formatDateTime(mark.signedAt) : "",
        })
      : t("contractPane.signedCaption", {
          method: mark.method ? ts(`method.${mark.method}.name`) : "",
          at: mark.signedAt ? formatDateTime(mark.signedAt) : "",
        });

  if (!tv4DependencyFixtures && !loading && !data && !signed.isError) {
    return tv4WorkflowDemo ? (
      <MockContractPreview contractId={contractId} />
    ) : (
      <UnavailablePanel featureKey="documents" />
    );
  }
  return (
    <section data-testid="contract-preview-pane">
      <div className={styles.header}>
        <Space size={6} wrap>
          <Typography.Text strong>{t("contractPane.title")}</Typography.Text>
          {data?.document.simulated ? (
            <Tooltip title={t("contractPane.simulatedHint")}>
              <Tag color="gold" style={{ margin: 0 }}>
                {t("contractPane.simulated")}
              </Tag>
            </Tooltip>
          ) : null}
        </Space>
        {data ? (
          <Space size={4} wrap className={styles.actions}>
            {signingPage ? (
              <Button
                size="small"
                icon={<EditOutlined />}
                onClick={() =>
                  pagesRef.current
                    ?.querySelector(`[data-page="${signingPage}"]`)
                    ?.scrollIntoView({ behavior: "smooth", block: "start" })
                }
              >
                {t("contractPane.toSignatures")}
              </Button>
            ) : null}
            <Button
              size="small"
              icon={<DownloadOutlined />}
              loading={download.isPending}
              onClick={() => download.mutate(data.document)}
            >
              {t("contractPane.download")}
            </Button>
          </Space>
        ) : null}
      </div>
      {loading ? (
        <Spin tip={t("contractPane.loading")}>
          <div style={{ height: 240 }} />
        </Spin>
      ) : null}
      {view.isError ||
      signed.isError ||
      pages.isError ||
      download.isError ||
      (data && !loading && !data.pages.length) ? (
        <Alert
          type="warning"
          showIcon
          title={t("contractPane.unavailable")}
          style={{ marginTop: 12 }}
        />
      ) : null}
      {data ? (
        <div ref={pagesRef} style={{ display: "grid", gap: 12, marginTop: 12 }}>
          {data.pages.map((page) => (
            <div
              key={page.pageNo}
              data-page={page.pageNo}
              style={{
                position: "relative",
                aspectRatio: `${page.width} / ${page.height}`,
                background: "white",
                border: "1px solid var(--border-subtle)",
                borderRadius: 4,
                overflow: "hidden",
              }}
            >
              {tv4DependencyFixtures ? (
                <PdfPageImage
                  contractId={contractId}
                  documentId={data.document.id}
                  page={page.pageNo}
                />
              ) : (
                <SigningPdfPage
                  contractId={contractId}
                  documentId={data.document.id}
                  page={page.pageNo}
                />
              )}
              {data.marks
                .filter((mark) => mark.page === page.pageNo)
                .map((mark) => (
                  <div key={mark.stepNo} data-testid="contract-preview-mark">
                    {mark.status === "SIGNED" ? (
                      <SignedMark
                        box={mark}
                        pageWidth={page.width}
                        pageHeight={page.height}
                        name={mark.signerName}
                        caption={caption(mark)}
                        organization={mark.organizationName}
                        sealLabel={t("contractPane.seal")}
                      />
                    ) : mark.status === "CURRENT" && mark.mine ? (
                      <div
                        data-testid="own-signature-preview"
                        style={{ opacity: 0.55 }}
                      >
                        <SignedMark
                          box={mark}
                          pageWidth={page.width}
                          pageHeight={page.height}
                          name={mark.signerName}
                          caption={t("contractPane.ownPreview")}
                          organization={mark.organizationName}
                          sealLabel={t("contractPane.seal")}
                        />
                      </div>
                    ) : (
                      <div
                        style={{
                          position: "absolute",
                          zIndex: 4,
                          left: percent(mark.x, page.width),
                          top: percent(mark.y, page.height),
                          width: percent(mark.w, page.width),
                          height: percent(mark.h, page.height),
                        }}
                      >
                        <PendingSignatureSlot
                          active={mark.status === "CURRENT"}
                          label={t(
                            mark.status === "CURRENT"
                              ? "contractPane.current"
                              : "contractPane.waiting",
                            { step: mark.stepNo, name: mark.signerName },
                          )}
                        />
                      </div>
                    )}
                  </div>
                ))}
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}

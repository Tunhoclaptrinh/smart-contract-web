import { useRef } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Alert, Button, Space, Spin, Tag, Tooltip, Typography } from "antd";
import { DownloadOutlined, EditOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { downloadBlob } from "@scw/ui";
import { useCurrentUser } from "@/shared/auth/session";
import { formatDateTime } from "@/shared/lib/format";
import {
  downloadDocumentContent,
  getSigningOverview,
  signingKeys,
} from "../api";
import {
  buildDefaultSlots,
  PAGE_HEIGHT,
  PAGE_WIDTH,
} from "../lib/signature-layout";
import type { SignStepView } from "../types";
import { DraftPageContent } from "./DraftPageContent";
import { PendingSignatureSlot, SignedMark } from "./DemoSignatureMarks";
import styles from "./ContractPreviewPane.module.css";

const percent = (value: number, of: number) => `${(value / of) * 100}%`;

/**
 * The contract document beside a signing action: every page drawn from the contract structure,
 * with signatures and seals overlaid by signing state, plus download of the real stored PDF
 * from `GET /documents/:id/content`.
 */
export function ContractPreviewPane({ contractId }: { contractId: string }) {
  const { t } = useTranslation("common");
  const { t: ts } = useTranslation("signing");
  const user = useCurrentUser();
  const pagesRef = useRef<HTMLDivElement>(null);

  const overview = useQuery({
    queryKey: signingKeys.overview(contractId, user.id),
    queryFn: () => getSigningOverview(contractId, user.id),
  });

  const download = useMutation({
    mutationFn: async ({
      documentId,
      fileName,
    }: {
      documentId: string;
      fileName: string;
    }) => downloadBlob(await downloadDocumentContent(documentId), fileName),
  });

  const data = overview.data;
  const signingPage = data
    ? (data.previewPages.find((p) => p.hasSignatureBlock)?.pageNo ??
      data.previewPages.at(-1)?.pageNo)
    : undefined;

  const caption = (step: SignStepView) =>
    step.method === "IMAGE"
      ? t("contractPane.imageCaption", {
          at: step.signedAt ? formatDateTime(step.signedAt) : "",
        })
      : t("contractPane.signedCaption", {
          method: step.method ? ts(`method.${step.method}.name`) : "",
          at: step.signedAt ? formatDateTime(step.signedAt) : "",
        });

  const defaultSlots = data
    ? buildDefaultSlots(data.steps, signingPage ?? data.pageCount)
    : {};

  return (
    <section data-testid="contract-preview-pane">
      <div className={styles.header}>
        <Space size={6} wrap>
          <Typography.Text strong>{t("contractPane.title")}</Typography.Text>
          {data?.simulated ? (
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
            {data.documentId ? (
              <Button
                size="small"
                icon={<DownloadOutlined />}
                loading={download.isPending}
                onClick={() =>
                  download.mutate({
                    documentId: data.documentId!,
                    fileName: data.fileName,
                  })
                }
              >
                {t("contractPane.download")}
              </Button>
            ) : (
              <Tooltip title={ts("unavailable.downloadDocument")}>
                <Button size="small" icon={<DownloadOutlined />} disabled>
                  {t("contractPane.download")}
                </Button>
              </Tooltip>
            )}
          </Space>
        ) : null}
      </div>

      {overview.isPending ? (
        <Spin tip={t("contractPane.loading")}>
          <div style={{ height: 240 }} />
        </Spin>
      ) : null}

      {overview.isError || download.isError ? (
        <Alert
          type="warning"
          showIcon
          title={t("contractPane.unavailable")}
          style={{ marginTop: 12 }}
        />
      ) : null}

      {data ? (
        <div ref={pagesRef} style={{ display: "grid", gap: 12, marginTop: 12 }}>
          {data.previewPages.map((page) => {
            const pageWidth = page.width ?? PAGE_WIDTH;
            const pageHeight = page.height ?? PAGE_HEIGHT;
            return (
              <div
                key={page.pageNo}
                data-page={page.pageNo}
                style={{
                  position: "relative",
                  aspectRatio: `${pageWidth} / ${pageHeight}`,
                  background: "white",
                  border: "1px solid var(--border-subtle)",
                  borderRadius: 4,
                  overflow: "hidden",
                }}
              >
                <DraftPageContent config={data} page={page.pageNo} />
                {data.steps.map((step) => {
                  const slot =
                    data.slots[step.stepNo] ?? defaultSlots[step.stepNo];
                  if (!slot || slot.page !== page.pageNo) return null;
                  const box = { x: slot.x, y: slot.y, w: slot.w, h: slot.h };
                  const mine = step.signerUserId === user.id;
                  return (
                    <div key={step.stepNo} data-testid="contract-preview-mark">
                      {step.status === "SIGNED" ? (
                        <SignedMark
                          box={box}
                          pageWidth={pageWidth}
                          pageHeight={pageHeight}
                          name={step.signerName}
                          caption={caption(step)}
                          organization={step.organizationName}
                          sealLabel={t("contractPane.seal")}
                        />
                      ) : step.status === "CURRENT" && mine ? (
                        <div
                          data-testid="own-signature-preview"
                          style={{ opacity: 0.55 }}
                        >
                          <SignedMark
                            box={box}
                            pageWidth={pageWidth}
                            pageHeight={pageHeight}
                            name={step.signerName}
                            caption={t("contractPane.ownPreview")}
                            organization={step.organizationName}
                            sealLabel={t("contractPane.seal")}
                          />
                        </div>
                      ) : (
                        <div
                          style={{
                            position: "absolute",
                            zIndex: 4,
                            left: percent(box.x, pageWidth),
                            top: percent(box.y, pageHeight),
                            width: percent(box.w, pageWidth),
                            height: percent(box.h, pageHeight),
                          }}
                        >
                          <PendingSignatureSlot
                            active={step.status === "CURRENT"}
                            label={t(
                              step.status === "CURRENT"
                                ? "contractPane.current"
                                : "contractPane.waiting",
                              { step: step.stepNo, name: step.signerName },
                            )}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}

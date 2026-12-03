import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Button, Tabs, Tooltip } from "antd";
import { DownloadOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { downloadBlob } from "@scw/ui";
import { Section } from "@/shared/ui/Section";
import { DocumentPreview } from "@/features/milestones/components/DocumentPreview";
import { documentContentPath } from "../api";
import styles from "./PagePreviewPanel.module.css";

/**
 * The document beside the upload form: the contract being drafted (regenerated as the form
 * changes) or the file chosen for signing. Unsaved form content never replaces the chosen file.
 * The tabs are the header; the PDF download sits at their right, next to the viewer's own tools.
 *
 * BTL (ported from CodeCash `PagePreviewPanel`): the BTL has no server rendering of the draft
 * (`/contract-samples`), so "Working draft" shows the text the terms make (`draft`, the
 * illustrative `ContractPreview`); "Selected document" shows the chosen file or the one stored by
 * signing (`documentId`) through the shared `DocumentPreview`.
 */
export function PagePreviewPanel({
  draft,
  file,
  documentId,
  name,
}: {
  draft: ReactNode;
  file?: File;
  documentId?: string;
  name: string;
}) {
  const { t } = useTranslation("contracts");
  const [active, setActive] = useState("draft");
  // The PDF the file tab shows, for the download button in the tab bar.
  const [pdf, setPdf] = useState<Blob>();
  const onFilePdf = useCallback((next?: Blob) => setPdf(next), []);
  useEffect(() => {
    if (file || documentId) setActive("file");
  }, [file, documentId]);
  const pdfName = name.replace(/\.[^.]+$/, "") || "contract";
  return (
    <Section
      framed
      style={{ background: "var(--bg-surface-alt)" }}
      bodyStyle={{ padding: "4px 16px 16px" }}
    >
      <Tabs
        className={styles.tabs}
        activeKey={active}
        onChange={setActive}
        tabBarExtraContent={
          active === "file" && pdf ? (
            <Tooltip title={t("contractUpload.preview.downloadPdf")}>
              <Button
                type="text"
                icon={<DownloadOutlined />}
                aria-label={t("contractUpload.preview.downloadPdf")}
                onClick={() => downloadBlob(pdf, `${pdfName}.pdf`)}
                data-testid="preview-download"
              />
            </Tooltip>
          ) : null
        }
        items={[
          {
            key: "draft",
            label: (
              <span className={styles.tabLabel}>
                {t("contractUpload.preview.working")}
              </span>
            ),
            children: <div data-testid="draft-live-preview">{draft}</div>,
          },
          {
            key: "file",
            label: t("contractUpload.preview.selected"),
            children: (
              <DocumentPreview
                file={file}
                previewPath={
                  documentId ? documentContentPath(documentId) : undefined
                }
                name={name}
                showDownload={false}
                onDocumentChange={onFilePdf}
              />
            ),
          },
        ]}
      />
    </Section>
  );
}

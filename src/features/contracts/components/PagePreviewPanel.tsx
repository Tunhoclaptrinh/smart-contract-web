import "../registerLocales";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { DownloadOutlined, SyncOutlined } from "@ant-design/icons";
import { Alert, Button, Spin, Tabs, Tooltip } from "antd";
import { useTranslation } from "react-i18next";
import { downloadBlob } from "@scw/ui";
import { Section } from "@/shared/ui/Section";
import { DocumentPreview } from "@/features/milestones/components/DocumentPreview";
import {
  documentContentPath,
  renderContractSample,
  type ContractSample,
} from "../api";
import styles from "./PagePreviewPanel.module.css";

/** Pause after the last keystroke before the sample is rendered again. */
const DEBOUNCE_MS = 800;

/**
 * The document beside the upload form: the contract being drafted (regenerated as the form
 * changes) or the file chosen for signing. Unsaved form content never replaces the chosen file.
 * The tabs are the header; the PDF download sits at their right, next to the viewer's own tools.
 *
 * BTL (ported from CodeCash `PagePreviewPanel`): the draft is rendered by the contract service
 * (`POST /contracts/samples`, a PDF directly instead of `/contract-samples` + conversion);
 * `fallback`, the illustrative text of the terms, shows when that rendering fails. "Selected
 * document" shows the chosen file or the one stored by signing (`documentId`).
 */
export function PagePreviewPanel({
  sample,
  fallback,
  file,
  documentId,
  name,
}: {
  sample?: Omit<ContractSample, "language">;
  fallback?: ReactNode;
  file?: File;
  documentId?: string;
  name: string;
}) {
  const { t, i18n } = useTranslation("contracts");
  const { t: tl } = useTranslation("contracts", { keyPrefix: "lite" });
  const [active, setActive] = useState("draft");
  // Last successful PDF stays on screen while a newer one is generated.
  const [result, setResult] = useState<{ key: string; file: File }>();
  const [failedKey, setFailedKey] = useState<string>();
  const [converting, setConverting] = useState(false);
  // The PDF each tab shows, for the download button in the tab bar.
  const [pdfs, setPdfs] = useState<{ draft?: Blob; file?: Blob }>({});
  const onDraftPdf = useCallback(
    (pdf?: Blob) => setPdfs((p) => ({ ...p, draft: pdf })),
    [],
  );
  const onFilePdf = useCallback(
    (pdf?: Blob) => setPdfs((p) => ({ ...p, file: pdf })),
    [],
  );
  const language = i18n.language.startsWith("vi") ? "vi" : "en";
  const input = useMemo<ContractSample | undefined>(
    () => (sample ? { ...sample, language } : undefined),
    [sample, language],
  );
  // The sample's content as a string: the render below runs again only when it really changed,
  // not on every new object with the same terms.
  const key = useMemo(() => (input ? JSON.stringify(input) : ""), [input]);
  const latest = useRef(input);
  latest.current = input;
  useEffect(() => {
    if (file || documentId) setActive("file");
  }, [file, documentId]);
  useEffect(() => {
    if (!key || active !== "draft") return;
    let current = true;
    const timer = setTimeout(() => {
      const input = latest.current;
      if (!input) return;
      renderContractSample(input)
        .then((pdf) => {
          if (!current) return;
          setFailedKey(undefined);
          setConverting(true);
          const fileName = `${input.code || "contract"}-sample.pdf`;
          setResult({
            key,
            file: new File([pdf], fileName, { type: "application/pdf" }),
          });
        })
        .catch(() => {
          if (current) setFailedKey(key);
        });
    }, DEBOUNCE_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [key, active]);
  const updating =
    !!key && failedKey !== key && (result?.key !== key || converting);
  const working = !key ? (
    <Spin>
      <div style={{ height: 220 }} />
    </Spin>
  ) : (
    <>
      {failedKey === key && (
        <Alert
          type="warning"
          showIcon
          title={tl("previewFailed")}
          style={{ marginBottom: 8 }}
        />
      )}
      {result ? (
        <DocumentPreview
          file={result.file}
          name={result.file.name}
          keepPrevious
          onLoadingChange={setConverting}
          showDownload={false}
          onDocumentChange={onDraftPdf}
        />
      ) : failedKey !== key ? (
        <Spin>
          <div style={{ height: 220 }} />
        </Spin>
      ) : (
        fallback
      )}
    </>
  );
  const pdf = active === "draft" ? pdfs.draft : pdfs.file;
  const pdfName =
    (active === "draft" ? result?.file.name : name)?.replace(/\.[^.]+$/, "") ||
    "contract";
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
          pdf ? (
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
                {updating ? (
                  <Tooltip title={t("contractUpload.preview.updating")}>
                    <SyncOutlined
                      spin
                      className={styles.updating}
                      aria-label={t("contractUpload.preview.updating")}
                      data-testid="draft-preview-updating"
                    />
                  </Tooltip>
                ) : null}
              </span>
            ),
            children: <div data-testid="draft-live-preview">{working}</div>,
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

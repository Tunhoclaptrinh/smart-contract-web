import "../registerLocales";
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Button, Select, Space } from "antd";
import { UploadOutlined } from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import { DocumentPreview } from "@/features/milestones/components/DocumentPreview";
import { documentContentPath } from "../api";
import type { Contract, DocumentRef } from "../types";

/**
 * CodeCash's "Original documents" tab (`shared/ui/ContractDocuments`): pick the contract file or
 * an appendix, download the original and read it. BTL: the files are the ones the draft stored
 * in signing (`document`, `appendices`), read through `/documents/{id}/content`; a contract
 * without a stored file shows the text its terms make (`fallback`) under the notice.
 */
export function ContractDocuments({
  contract,
  fallback,
  editable,
}: {
  contract: Contract;
  fallback: ReactNode;
  /** The caller may still edit the draft: offer to attach the file in step 1. */
  editable: boolean;
}) {
  const { t } = useTranslation("contracts");
  const navigate = useNavigate();
  const files: DocumentRef[] = [
    ...(contract.document ? [contract.document] : []),
    ...(contract.appendices ?? []),
  ];
  const [selected, setSelected] = useState<string>();
  const file = files.find((item) => item.id === selected) ?? files[0];
  if (!file)
    return (
      <Space orientation="vertical" size={16} style={{ width: "100%" }}>
        <Alert
          type="info"
          showIcon
          title={t("detail.documents.noFile")}
          action={
            editable ? (
              <Button
                size="small"
                icon={<UploadOutlined />}
                onClick={() =>
                  navigate(
                    `/contracts/new?draft=${encodeURIComponent(contract.id)}&step=0`,
                  )
                }
                data-testid="documents-attach"
              >
                {t("detail.documents.attach")}
              </Button>
            ) : null
          }
        />
        {fallback}
      </Space>
    );
  return (
    <Space
      orientation="vertical"
      style={{ width: "100%" }}
      data-testid="contract-documents"
    >
      <Select
        style={{ width: "100%" }}
        value={file.id}
        onChange={setSelected}
        options={files.map((item) => ({ value: item.id, label: item.name }))}
        aria-label={t("detail.tabs.documents")}
      />
      <DocumentPreview
        key={file.id}
        previewPath={documentContentPath(file.id)}
        name={file.name}
      />
    </Space>
  );
}

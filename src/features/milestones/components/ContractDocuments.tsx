import { UnavailablePanel } from "./UnavailablePanel";
import { DownloadOutlined } from "@ant-design/icons";
import { downloadBlob } from "@scw/ui";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Alert, Button, Select, Space, Spin } from "antd";
import { useTranslation } from "react-i18next";
import { downloadDocumentContent } from "@/features/signing/api";
import { usePermission } from "@/shared/auth/Can";
import { useCurrentUser } from "@/shared/auth/session";
import { signedContractDocumentQuery } from "../api";
import { DocumentPreview } from "./DocumentPreview";
export function ContractDocuments({ contractId }: { contractId: string }) {
  const { t } = useTranslation("contracts");
  const user = useCurrentUser();
  const canRead = usePermission("documents:read");
  const canDownload = usePermission("documents:download");
  const query = useQuery({
    ...signedContractDocumentQuery(contractId, user.id),
    enabled: canRead,
  });
  const file = query.data?.document;
  const original = useMutation({
    mutationFn: async () => {
      if (file) downloadBlob(await downloadDocumentContent(file.id), file.name);
    },
  });
  if (!canRead)
    return (
      <Space orientation="vertical" style={{ width: "100%" }}>
        <Select
          disabled
          aria-label={t("contractUpload.preview.noStoredFile")}
        />
        <Button disabled icon={<DownloadOutlined />}>
          {t("contractUpload.preview.downloadOriginal")}
        </Button>
        <UnavailablePanel featureKey="documents" />
      </Space>
    );
  if (query.isPending) return <Spin />;
  if (query.isError)
    return (
      <Alert type="warning" title={t("contractUpload.preview.unavailable")} />
    );
  if (!file)
    return (
      <Alert type="info" title={t("contractUpload.preview.noStoredFile")} />
    );
  return (
    <Space orientation="vertical" style={{ width: "100%" }}>
      <Select
        style={{ width: "100%" }}
        value={file.id}
        options={[{ value: file.id, label: file.name }]}
      />
      <Button
        icon={<DownloadOutlined />}
        disabled={!canDownload}
        loading={original.isPending}
        onClick={() => original.mutate()}
      >
        {t("contractUpload.preview.downloadOriginal")}
      </Button>
      {original.isError ? (
        <Alert type="error" title={t("contractUpload.preview.unavailable")} />
      ) : null}
      {canDownload && file.kind === "PDF" ? (
        <DocumentPreview
          previewPath={`/documents/${encodeURIComponent(file.id)}/content`}
          name={file.name}
          showDownload={false}
        />
      ) : null}
    </Space>
  );
}

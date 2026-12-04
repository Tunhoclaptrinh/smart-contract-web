import { formatMoney } from "@/shared/lib/format";
import { downloadEvidenceDocument, type EvidenceRecord } from "../api";
import { capabilities } from "../legacyApi";
import { useMutation } from "@tanstack/react-query";
import { DownloadOutlined } from "@ant-design/icons";
import { Button, Space, Tag, Tooltip } from "antd";
import { useTranslation } from "react-i18next";
import { downloadBlob } from "@scw/ui";
import type { EventRow } from "../types";
import { platform } from "@/shared/api/platform";
import { formatDateTime } from "@/shared/lib/format";
import { useApiErrorMessage } from "../hooks/useApiErrorMessage";

/**
 * The document an event rests on: a download of the stored file (checked against its hash by the API)
 * and whether the submitter's signature still covers it. Imported events only have a file name.
 */
function EvidenceDocumentLinkAvailable({ event }: { event: EventRow }) {
  const { t } = useTranslation("milestones");
  const failed = useApiErrorMessage();
  const document = event.document;
  const download = useMutation({
    mutationFn: async () =>
      downloadBlob(
        await platform.download(
          `/evidence-documents/${encodeURIComponent(event.id)}/download`,
        ),
        document!.fileName,
      ),
    onError: failed,
  });
  const invoice = event.invoice ? (
    <Tag style={{ margin: 0 }} data-testid="invoice-reference">
      {t("invoice.summary", {
        reference: `${event.invoice.symbol} · ${event.invoice.number}`,
        amount: formatMoney(event.invoice.amountVnd, "full"),
      })}
    </Tag>
  ) : null;
  if (!document)
    return (
      <Space size={4} wrap>
        {event.fileName ?? "—"}
        {invoice}
      </Space>
    );
  const intact = document.signatureValid && document.stored;
  return (
    <Space size={4} wrap>
      <Button
        type="link"
        size="small"
        icon={<DownloadOutlined />}
        loading={download.isPending}
        onClick={() => download.mutate()}
        style={{ paddingInline: 0 }}
        data-testid="evidence-download"
      >
        {document.fileName}
      </Button>
      <Tooltip
        title={t("evidenceDocument.signedBy", {
          name: document.signedBy,
          at: formatDateTime(document.signedAt),
        })}
      >
        <Tag color={intact ? "success" : "error"} style={{ margin: 0 }}>
          {t(intact ? "evidenceDocument.signed" : "evidenceDocument.broken")}
        </Tag>
      </Tooltip>
      {invoice}
    </Space>
  );
}

export function EvidenceDocumentLink({
  event,
  record,
}: {
  event?: EventRow;
  record?: EvidenceRecord;
}) {
  const { t } = useTranslation("milestones");
  const failed = useApiErrorMessage();
  const download = useMutation({
    mutationFn: async (value: EvidenceRecord) => {
      if (value.documentId)
        downloadBlob(
          await downloadEvidenceDocument(value.documentId),
          value.fileName,
        );
    },
    onError: failed,
  });
  return record ? (
    <Space wrap>
      {record.documentId ? (
        <Button
          type="link"
          size="small"
          icon={<DownloadOutlined />}
          loading={download.isPending}
          onClick={() => download.mutate(record)}
          style={{ paddingInline: 0 }}
        >
          {record.fileName}
        </Button>
      ) : (
        <span>{record.fileName}</span>
      )}
      <Tag
        color={
          record.verificationStatus === "VERIFIED"
            ? "success"
            : record.verificationStatus === "REJECTED"
              ? "error"
              : undefined
        }
      >
        {t(`execution:evidenceStatus.${record.verificationStatus}`, {
          defaultValue: t("execution:evidenceStatus.UNVERIFIED"),
        })}
      </Tag>
    </Space>
  ) : event && capabilities.contractFiles ? (
    <EvidenceDocumentLinkAvailable event={event} />
  ) : (
    <span>{t("restore.unavailableShort")}</span>
  );
}

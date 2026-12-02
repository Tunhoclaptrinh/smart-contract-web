import { Descriptions, Tag, Typography } from "antd";
import { useTranslation } from "react-i18next";
import { formatDateTime } from "@/shared/lib/format";
import { Money } from "@/shared/ui/Money";
import type { EvidenceRecord } from "../api";
import styles from "../pages/EvidenceSubmissionPage.module.css";
import { PdfTile } from "./PdfTile";

export function EvidenceViewer({ records }: { records: EvidenceRecord[] }) {
  const { t } = useTranslation("execution");
  if (!records.length)
    return (
      <Typography.Text type="secondary">{t("noEvidence")}</Typography.Text>
    );
  return records.map((record) => (
    <div key={record.id} className={`${styles.file} ${styles.fileExtra}`}>
      <PdfTile variant="plain" />
      <div className={styles.fileInfo} style={{ overflowWrap: "anywhere" }}>
        <strong>{record.fileName}</strong>
        <div className={styles.fileMeta}>
          {formatDateTime(record.submittedAt)}
        </div>
        <Tag>
          {t(`evidenceStatus.${record.verificationStatus}`, {
            defaultValue: t("evidenceStatus.UNVERIFIED"),
          })}
        </Tag>
        <Typography.Paragraph
          copyable={{ text: record.sha256 }}
          className={styles.fileMeta}
        >
          {t("sha256")} · {record.sha256}
        </Typography.Paragraph>
        {record.invoice && (
          <Descriptions
            column={1}
            size="small"
            items={[
              {
                key: "number",
                label: t("invoiceNumber"),
                children: `${record.invoice.symbol} / ${record.invoice.number}`,
              },
              {
                key: "tax",
                label: t("sellerTaxCode"),
                children: record.invoice.sellerTaxCode,
              },
              {
                key: "net",
                label: t("netVnd"),
                children: (
                  <Money value={record.invoice.netVnd} context="full" />
                ),
              },
              {
                key: "vat",
                label: t("vatVnd"),
                children: (
                  <Money value={record.invoice.vatVnd} context="full" />
                ),
              },
              {
                key: "amount",
                label: t("amountVnd"),
                children: (
                  <Money value={record.invoice.amountVnd} context="full" />
                ),
              },
            ]}
          />
        )}
      </div>
    </div>
  ));
}

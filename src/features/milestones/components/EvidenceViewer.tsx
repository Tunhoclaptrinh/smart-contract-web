import { Descriptions, Typography } from "antd";
import { useTranslation } from "react-i18next";
import { formatDateTime } from "@/shared/lib/format";
import { Money } from "@/shared/ui/Money";
import type { EvidenceRecord } from "../api";
import styles from "../pages/EvidenceSubmissionPage.module.css";
import { PdfTile } from "./PdfTile";
import { EvidenceDocumentLink } from "./EvidenceDocumentLink";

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
        <EvidenceDocumentLink record={record} />
        <div className={styles.fileMeta}>
          {formatDateTime(record.submittedAt)}
          {record.signedBy && (
            <> · {t("evidenceSubmittedBy", { name: record.signedBy })}</>
          )}
        </div>
        {record.verificationStatus === "REJECTED" && (
          <Typography.Text type="danger">
            {t("evidenceReplace")}
          </Typography.Text>
        )}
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

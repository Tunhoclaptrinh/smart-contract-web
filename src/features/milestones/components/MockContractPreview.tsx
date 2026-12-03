import { DownloadOutlined } from "@ant-design/icons";
import { Button, Space, Tag, Typography } from "antd";
import { useTranslation } from "react-i18next";
import { downloadBlob } from "@scw/ui";
import {
  contractFile,
  fixtureDocumentImage,
  fixtureDocumentPdf,
} from "../tools/dependency-fixtures.mjs";
import styles from "./ContractPreviewPane.module.css";

const image = `data:image/svg+xml,${encodeURIComponent(fixtureDocumentImage())}`;

export function MockContractPreview({ contractId }: { contractId: string }) {
  const { t } = useTranslation(["milestones", "common"]);
  return (
    <section data-testid="contract-preview-pane">
      <div className={styles.header}>
        <Space size={6} wrap>
          <Typography.Text strong>
            {t("common:contractPane.title")}
          </Typography.Text>
          <Tag color="gold">{t("workflowDemo.label")}</Tag>
        </Space>
        <Button
          size="small"
          className={styles.actions}
          icon={<DownloadOutlined />}
          onClick={() =>
            downloadBlob(
              new Blob([fixtureDocumentPdf()], { type: "application/pdf" }),
              contractFile.document.name,
            )
          }
        >
          {t("workflowDemo.download")}
        </Button>
      </div>
      <Typography.Paragraph type="secondary" style={{ marginBlock: 12 }}>
        {t("workflowDemo.sampleFor", { contractId })}
      </Typography.Paragraph>
      <img
        src={image}
        alt={t("workflowDemo.sample")}
        width={595}
        height={842}
        style={{ width: "100%", height: "auto", display: "block" }}
      />
    </section>
  );
}

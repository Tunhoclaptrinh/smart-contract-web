import "../registerLocales";
import { useTranslation } from "react-i18next";
import { Button, Popconfirm, Space, Typography } from "antd";
import { HistoryOutlined, UndoOutlined } from "@ant-design/icons";
import { ToneTag } from "@/shared/ui/ToneTag";

/**
 * Whose setting a company sees (Salesforce, SAP: inherited from the platform until overridden),
 * and the way back to the platform's. The platform's own row (`id` DEFAULT) has no default to
 * return to, so it shows neither.
 */
export function CompanySettingBar({
  id,
  inherited,
  canEdit,
  resetting,
  onReset,
  onHistory,
}: {
  id?: string;
  inherited?: boolean;
  canEdit: boolean;
  resetting: boolean;
  onReset: () => void;
  onHistory: () => void;
}) {
  const { t } = useTranslation("contracts");
  const company = !!id && id !== "DEFAULT";
  return (
    <Space wrap size={12} data-testid="company-setting">
      {company ? (
        <span data-testid="setting-source">
          <ToneTag tone={inherited ? "neutral" : "primary"}>
            {t(inherited ? "companySetting.inherited" : "companySetting.own")}
          </ToneTag>
        </span>
      ) : (
        <span data-testid="setting-source">
          <ToneTag tone="primary">{t("companySetting.platform")}</ToneTag>
        </span>
      )}
      <Typography.Text type="secondary">
        {t(
          company
            ? inherited
              ? "companySetting.inheritedHint"
              : "companySetting.ownHint"
            : "companySetting.platformHint",
        )}
      </Typography.Text>
      {canEdit && (
        <Button
          icon={<HistoryOutlined />}
          onClick={onHistory}
          data-testid="setting-history"
        >
          {t("approvalTiers.history")}
        </Button>
      )}
      {canEdit && company && !inherited && (
        <Popconfirm
          title={t("companySetting.resetConfirm")}
          okText={t("companySetting.reset")}
          onConfirm={onReset}
        >
          <Button
            icon={<UndoOutlined />}
            loading={resetting}
            data-testid="setting-reset"
          >
            {t("companySetting.reset")}
          </Button>
        </Popconfirm>
      )}
    </Space>
  );
}

import "../registerLocales";
import { useTranslation } from "react-i18next";
import { Button, Popconfirm, Space, Typography } from "antd";
import { HistoryOutlined, UndoOutlined } from "@ant-design/icons";
import { ToneTag } from "@/shared/ui/ToneTag";

/**
 * Whose setting a company sees (Salesforce, SAP: inherited from the platform until overridden),
 * and the way back to the platform's. The platform's own row (`id` DEFAULT) has no default to
 * return to, so it shows neither. With `typeName`, the setting of one contract type, which
 * follows the general one until set (`<owner>:<type>`).
 */
export function CompanySettingBar({
  id,
  inherited,
  canEdit,
  resetting,
  onReset,
  onHistory,
  typeName,
}: {
  id?: string;
  inherited?: boolean;
  canEdit: boolean;
  resetting: boolean;
  onReset: () => void;
  onHistory: () => void;
  typeName?: string;
}) {
  const { t } = useTranslation("contracts");
  const company = !!id && id !== "DEFAULT";
  // A contract type's own setting: the same states, said against the general one.
  const key = (name: string) =>
    typeName && name !== "platform" && name !== "platformHint"
      ? `companySetting.type.${name}`
      : `companySetting.${name}`;
  return (
    <Space wrap size={12} data-testid="company-setting">
      {company ? (
        <span data-testid="setting-source">
          <ToneTag tone={inherited ? "neutral" : "primary"}>
            {t(key(inherited ? "inherited" : "own"), { type: typeName })}
          </ToneTag>
        </span>
      ) : (
        <span data-testid="setting-source">
          <ToneTag tone="primary">{t(key("platform"))}</ToneTag>
        </span>
      )}
      {/* A card title keeps one line: the hint wraps instead of being cut on a phone. */}
      <Typography.Text type="secondary" style={{ whiteSpace: "normal" }}>
        {t(
          key(
            company
              ? inherited
                ? "inheritedHint"
                : "ownHint"
              : "platformHint",
          ),
          { type: typeName },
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
          title={t(key("resetConfirm"), { type: typeName })}
          okText={t(key("reset"))}
          onConfirm={onReset}
        >
          <Button
            icon={<UndoOutlined />}
            loading={resetting}
            data-testid="setting-reset"
          >
            {t(key("reset"))}
          </Button>
        </Popconfirm>
      )}
    </Space>
  );
}

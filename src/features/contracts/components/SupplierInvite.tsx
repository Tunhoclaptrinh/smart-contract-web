import "../registerLocales";
import { App, Button, Space } from "antd";
import { CopyOutlined, MailOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import type { PendingSupplier } from "../types";

/** Where a supplier signs its company up: the web's own sign-up page. */
export const signUpLink = () => `${window.location.origin}/register`;

/**
 * The invitation the drafter sends a supplier with no account: the sign-up link and the tax code
 * to register with, so the contract service links the draft once it does. The system sends no mail
 * yet (identity has no mail server), so the drafter copies it or opens their own mail app.
 */
export function SupplierInvite({
  supplier,
  contractTitle,
}: {
  supplier: PendingSupplier;
  contractTitle?: string;
}) {
  const { t } = useTranslation("contracts");
  const { message } = App.useApp();
  const text = t("draft.pendingSupplier.invite.body", {
    name: supplier.name.trim(),
    title: contractTitle?.trim() || t("draft.pendingSupplier.invite.untitled"),
    link: signUpLink(),
    taxCode: supplier.taxCode.trim(),
  });
  const email = supplier.email?.trim();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      void message.success(t("draft.pendingSupplier.invite.copied"));
    } catch {
      void message.error(t("draft.pendingSupplier.invite.copyFailed"));
    }
  };
  const mailto = email
    ? `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(
        t("draft.pendingSupplier.invite.subject"),
      )}&body=${encodeURIComponent(text)}`
    : undefined;
  return (
    <Space wrap size="small">
      <Button
        size="small"
        icon={<CopyOutlined />}
        onClick={() => void copy()}
        disabled={!supplier.taxCode.trim()}
        data-testid="supplier-invite-copy"
      >
        {t("draft.pendingSupplier.invite.copy")}
      </Button>
      {mailto ? (
        <Button
          size="small"
          icon={<MailOutlined />}
          href={mailto}
          data-testid="supplier-invite-mail"
        >
          {t("draft.pendingSupplier.invite.mail")}
        </Button>
      ) : null}
    </Space>
  );
}

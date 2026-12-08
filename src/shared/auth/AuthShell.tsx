import type { ReactNode } from "react";
import { Alert, Form, Input, Typography } from "antd";
import {
  AuditOutlined,
  FileProtectOutlined,
  SafetyCertificateOutlined,
} from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { ApiError } from "@scw/api-client";
import { PreferenceControls } from "../layout/PreferenceControls";
import { BrandMark } from "../ui/BrandMark";
import styles from "./LoginPage.module.css";

const HIGHLIGHTS = [
  { key: "sign", icon: <SafetyCertificateOutlined /> },
  { key: "evidence", icon: <FileProtectOutlined /> },
  { key: "audit", icon: <AuditOutlined /> },
] as const;

/** Shared brand panel for signed-out pages; hidden on narrow screens. UI lineage: docs/NGUON_GOC.md. */
export function AuthBrandPanel() {
  const { t } = useTranslation("common");
  return (
    <aside className={styles.brandPanel}>
      <div className={styles.brand}>
        <BrandMark size={40} inverse />
        <span>
          <b>{t("brand.name")}</b>
          <small>{t("brand.product")}</small>
        </span>
      </div>
      <p className={styles.tagline}>{t("login.subtitle")}</p>
      <ul className={styles.highlights}>
        {HIGHLIGHTS.map((item) => (
          <li key={item.key}>
            <span className={styles.highlightIcon}>{item.icon}</span>
            {t(`login.highlights.${item.key}`)}
          </li>
        ))}
      </ul>
    </aside>
  );
}

/**
 * The frame of the signed-out pages (register, forgot, reset, invitation, SSO callback): the same
 * two panels as the sign-in page (brand, then the form with language and theme), a title and, when
 * the API refused, the translated reason (`auth.errors.<CODE>`). `wide` fits a longer form.
 */
export function AuthShell(props: {
  title: string;
  intro?: ReactNode;
  error?: string | null;
  wide?: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation("common");
  return (
    <div className={styles.page}>
      <AuthBrandPanel />
      <main className={styles.formPanel}>
        <div className={styles.toolbar}>
          <PreferenceControls />
        </div>
        <div className={`${styles.form} ${props.wide ? styles.formWide : ""}`}>
          <div className={styles.compactBrand}>
            <BrandMark size={36} />
            <b>{t("brand.name")}</b>
          </div>
          <Typography.Title level={2} className={styles.title}>
            {props.title}
          </Typography.Title>
          {props.intro ? (
            <Typography.Paragraph type="secondary" className={styles.intro}>
              {props.intro}
            </Typography.Paragraph>
          ) : (
            <div className={styles.introGap} />
          )}
          {props.error ? (
            <Alert
              type="error"
              showIcon
              style={{ marginBottom: 16 }}
              title={authErrorText(t, props.error)}
              data-testid="auth-error"
            />
          ) : null}
          {props.children}
        </div>
      </main>
    </div>
  );
}

/** The quiet link back to sign-in under a signed-out form. */
export function AuthFooter({ children }: { children: ReactNode }) {
  return <div className={styles.footer}>{children}</div>;
}

/** The business code of a failure (ApiError instance or serialized thunk error), for `auth.errors.<CODE>`. */
export function errorCode(failure: unknown): string {
  if (failure instanceof ApiError) return failure.code;
  if (
    failure &&
    typeof failure === "object" &&
    "code" in failure &&
    typeof (failure as { code?: unknown }).code === "string"
  ) {
    return (failure as { code: string }).code;
  }
  return "UNKNOWN";
}

export function authErrorText(
  t: (key: string, options?: Record<string, unknown>) => string,
  code: string,
) {
  return t(`auth.errors.${code}`, { defaultValue: t("auth.errors.UNKNOWN") });
}

/**
 * New password and its confirmation, with the rules the API applies (12–128 characters); the
 * API also refuses common passwords and passwords built on the email, shown as its error.
 */
export function NewPasswordFields({ name = "password" }: { name?: string }) {
  const { t } = useTranslation("common");
  return (
    <>
      <Form.Item
        name={name}
        label={t("auth.newPassword")}
        extra={t("auth.passwordHint")}
        rules={[
          {
            required: true,
            message: t("forms.required", { field: t("auth.newPassword") }),
          },
          { min: 12, message: t("auth.errors.PASSWORD_MINIMUM_12_CHARACTERS") },
          {
            max: 128,
            message: t("auth.errors.PASSWORD_MINIMUM_12_CHARACTERS"),
          },
        ]}
      >
        <Input.Password
          maxLength={128}
          autoComplete="new-password"
          data-testid="new-password"
        />
      </Form.Item>
      <Form.Item
        name="confirm"
        label={t("auth.confirmPassword")}
        dependencies={[name]}
        rules={[
          {
            required: true,
            message: t("forms.required", { field: t("auth.confirmPassword") }),
          },
          ({ getFieldValue }) => ({
            validator: (_, value) =>
              !value || value === getFieldValue(name)
                ? Promise.resolve()
                : Promise.reject(new Error(t("auth.mismatch"))),
          }),
        ]}
      >
        <Input.Password
          maxLength={128}
          autoComplete="new-password"
          data-testid="confirm-password"
        />
      </Form.Item>
    </>
  );
}

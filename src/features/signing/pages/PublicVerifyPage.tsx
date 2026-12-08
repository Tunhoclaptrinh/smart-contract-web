import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Alert, Button, Card, Input, Space, Typography } from "antd";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { publicVerifyHash } from "../api";
import { SigningError } from "../components/SigningError";
import { SideCard } from "@/shared/ui/SidePanel";
import type { PublicVerifyResponse } from "../types";
import { FileCheckSection } from "./SignatureVerificationPage";
import "../signingTokens.css";

/**
 * Unauthenticated guest verification (`/public/verify`) backed by `GET /api/v1/public/verify`.
 */
export default function PublicVerifyPage() {
  const { t } = useTranslation("signing");
  const [hash, setHash] = useState("");
  const verify = useMutation<PublicVerifyResponse, unknown, string>({
    mutationFn: (value) => publicVerifyHash(value),
  });

  const normalized = hash.trim().toLowerCase();
  const validHex = /^[a-f0-9]{64}$/.test(normalized);

  return (
    <main
      style={{
        maxWidth: 680,
        margin: "40px auto",
        padding: "0 16px",
        display: "grid",
        gridTemplateColumns: "minmax(0, 1fr)",
        overflowWrap: "anywhere",
        gap: 16,
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <Typography.Title level={3} style={{ margin: 0 }}>
          {t("publicVerify.title")}
        </Typography.Title>
        <Link to="/login">
          <Button size="small">{t("publicVerify.backToApp")}</Button>
        </Link>
      </div>
      <Typography.Text type="secondary">
        {t("publicVerify.subtitle")}
      </Typography.Text>

      <Card>
        <Space.Compact style={{ width: "100%" }}>
          <Input
            value={hash}
            onChange={(e) => setHash(e.target.value)}
            placeholder={t("publicVerify.sha256Placeholder")}
            aria-label={t("publicVerify.sha256Label")}
            data-testid="public-verify-hash"
          />
          <Button
            type="primary"
            disabled={!validHex}
            loading={verify.isPending}
            onClick={() => verify.mutate(normalized)}
            data-testid="public-verify-submit"
          >
            {t("publicVerify.checkButton")}
          </Button>
        </Space.Compact>

        {verify.data ? (
          <Alert
            style={{ marginTop: 12 }}
            type={verify.data.status === "VALID" ? "success" : "warning"}
            showIcon
            title={
              verify.data.status === "VALID"
                ? t("btl.publicMatched")
                : t(`verify.check.result.${verify.data.status}`)
            }
            description={
              verify.data.contractId
                ? `${verify.data.contractId} · ${verify.data.sha256}`
                : verify.data.sha256
            }
          />
        ) : verify.isError ? (
          <SigningError error={verify.error} />
        ) : null}
      </Card>

      <SideCard>
        <FileCheckSection />
      </SideCard>
    </main>
  );
}

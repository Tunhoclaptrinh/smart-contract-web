import { useMutation } from "@tanstack/react-query";
import { Alert, Button, Card, Form, Input } from "antd";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router-dom";
import { verifyPublicHash } from "../api";
import { isSha256 } from "../lib/ui";
import { SigningError } from "../components/SigningError";
import { FileCheck } from "./SignatureVerificationPage";

export default function PublicVerificationPage() {
  const { t } = useTranslation("signing");
  const [params] = useSearchParams();
  const verify = useMutation({
    mutationFn: (hash: string) => verifyPublicHash(hash),
  });
  return (
    <main style={{ maxWidth: 900, margin: "24px auto", padding: 16 }}>
      <Card title={<h1>{t("btl.publicTitle")}</h1>}>
        <Alert type="info" title={t("localProof.notice")} />
        <Form
          layout="vertical"
          initialValues={{ hash: params.get("hash") ?? "" }}
          onFinish={(value: { hash: string }) =>
            verify.mutate(value.hash.trim())
          }
        >
          <Form.Item
            name="hash"
            label={t("btl.documentHash")}
            rules={[
              {
                validator: (_, value: string) =>
                  isSha256(value?.trim() ?? "")
                    ? Promise.resolve()
                    : Promise.reject(new Error(t("btl.invalidHash"))),
              },
            ]}
          >
            <Input />
          </Form.Item>
          <Button htmlType="submit" type="primary" loading={verify.isPending}>
            {t("btl.runVerification")}
          </Button>
        </Form>
        <SigningError error={verify.error} />
        {verify.data ? (
          <Alert
            role="status"
            type={verify.data.status === "VALID" ? "success" : "warning"}
            title={t(`btl.public.${verify.data.status}`, {
              defaultValue: t("btl.unknownStatus"),
            })}
            description={verify.data.contractId ?? t("btl.noData")}
          />
        ) : null}
        <FileCheck />
        <Link to="/login">{t("btl.login")}</Link>
      </Card>
    </main>
  );
}

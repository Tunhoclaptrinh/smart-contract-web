import { Alert, Form, Input, Modal } from "antd";
import { addVnd, tryParseVnd } from "@scw/contracts";
import { useTranslation } from "react-i18next";
import { Money } from "@/shared/ui/Money";
import { MoneyInput } from "@/shared/ui/MoneyInput";
import type { InvoiceInput } from "../api";

type InvoiceFields = Omit<InvoiceInput, "amountVnd">;

export function InvoiceFormModal({
  open,
  plannedVnd,
  pending,
  error,
  submitLabel,
  onCancel,
  onSubmit,
}: {
  open: boolean;
  plannedVnd: string;
  pending: boolean;
  error?: string;
  submitLabel?: string;
  onCancel: () => void;
  onSubmit: (invoice: InvoiceInput) => void;
}) {
  const { t } = useTranslation("execution");
  const [form] = Form.useForm<InvoiceFields>();
  const net = Form.useWatch("netVnd", form);
  const vat = Form.useWatch("vatVnd", form);
  const amount =
    tryParseVnd(net) !== null && tryParseVnd(vat) !== null
      ? addVnd(net, vat)
      : null;
  const required = [{ required: true }];
  return (
    <Modal
      open={open}
      title={t("invoiceDetails")}
      onCancel={onCancel}
      onOk={() => form.submit()}
      confirmLoading={pending}
      okText={submitLabel ?? t("submitEvidence")}
      destroyOnHidden
    >
      {error && <Alert type="error" showIcon title={error} />}
      <Form<InvoiceFields>
        form={form}
        layout="vertical"
        preserve={false}
        onFinish={(values) => {
          const amountVnd = addVnd(values.netVnd, values.vatVnd);
          if (amountVnd !== plannedVnd) {
            form.setFields([
              { name: "vatVnd", errors: [t("errors.INVOICE_AMOUNT_MISMATCH")] },
            ]);
            return;
          }
          onSubmit({ ...values, amountVnd });
        }}
      >
        <Form.Item name="symbol" label={t("invoiceSymbol")} rules={required}>
          <Input />
        </Form.Item>
        <Form.Item name="number" label={t("invoiceNumber")} rules={required}>
          <Input />
        </Form.Item>
        <Form.Item name="issueDate" label={t("issueDate")} rules={required}>
          <Input type="date" />
        </Form.Item>
        <Form.Item
          name="sellerTaxCode"
          label={t("sellerTaxCode")}
          rules={required}
        >
          <Input />
        </Form.Item>
        <Form.Item
          name="buyerTaxCode"
          label={t("buyerTaxCode")}
          rules={required}
        >
          <Input />
        </Form.Item>
        <Form.Item name="netVnd" label={t("netVnd")} rules={required}>
          <MoneyInput />
        </Form.Item>
        <Form.Item
          name="vatRatePct"
          label={t("vatRatePct")}
          rules={[...required, { pattern: /^\d+(\.\d+)?$/ }]}
        >
          <Input inputMode="decimal" />
        </Form.Item>
        <Form.Item name="vatVnd" label={t("vatVnd")} rules={required}>
          <MoneyInput />
        </Form.Item>
        <p>
          {t("amountVnd")} · <Money value={amount} context="full" />
        </p>
        <p>
          {t("planned")} · <Money value={plannedVnd} context="full" />
        </p>
      </Form>
    </Modal>
  );
}

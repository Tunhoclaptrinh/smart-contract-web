import "../registerLocales";
import type { ReactNode } from "react";
import { Form } from "antd";
import { useErrorText } from "../lib/errorText";

/**
 * A table cell's control with the service's problem under it, in the form's error style. The
 * wrapper stays the same with or without a problem, so the control keeps its focus.
 */
export function FieldError({
  code,
  children,
}: {
  code?: string | null;
  children: ReactNode;
}) {
  const errorText = useErrorText();
  return (
    <Form.Item
      noStyle={!code}
      style={{ margin: 0 }}
      validateStatus={code ? "error" : undefined}
      help={errorText(code)}
    >
      {children}
    </Form.Item>
  );
}

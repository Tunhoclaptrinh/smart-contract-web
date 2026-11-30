import type { ReactNode } from "react";
import { Typography } from "antd";

/**
 * A titled group of fields inside a drafting step. The title sits on the same left edge as the
 * fields below it, so a long form reads as one column.
 */
export function StepSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section style={{ marginBottom: 24 }}>
      <Typography.Title level={5} style={{ marginTop: 0, marginBottom: 12 }}>
        {title}
      </Typography.Title>
      {children}
    </section>
  );
}

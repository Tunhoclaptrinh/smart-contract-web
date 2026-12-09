import type { ReactNode } from "react";
import { Divider } from "antd";
import styles from "./ContractUploadForm.module.css";

/**
 * A titled group of fields inside a drafting step, headed like the other sections of the steps
 * (a divider with the title at its start), so every step reads the same way.
 */
export function StepSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section>
      <Divider className={styles.divider} titlePlacement="start">
        {title}
      </Divider>
      {children}
    </section>
  );
}

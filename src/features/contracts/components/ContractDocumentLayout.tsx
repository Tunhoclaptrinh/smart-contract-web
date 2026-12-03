import { useState, type ReactNode } from "react";
import { Button, Drawer, Grid } from "antd";
import { FileTextOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { Panel } from "@/shared/ui/Panel";
import { SplitView } from "@/shared/ui/SplitView";
import styles from "./ContractDocumentLayout.module.css";

/**
 * The contract document beside the page, as CodeCash's contract detail lays it out
 * (`ContractSideLayout`): on wide screens the document on the left, kept in view while scrolling,
 * and the information on the right, split by a bar that resizes or collapses the document; a
 * "View contract" drawer on narrow ones. Before signing there is no signed file yet, so the
 * document is the text the terms make (`document`), not the signing service's pages.
 */
export function ContractDocumentLayout({
  document,
  children,
}: {
  document: ReactNode;
  children: ReactNode;
}) {
  const { t } = useTranslation("common");
  const wide = Grid.useBreakpoint().xl;
  const [open, setOpen] = useState(false);
  return (
    <>
      {wide ? null : (
        <Button
          icon={<FileTextOutlined />}
          onClick={() => setOpen(true)}
          style={{ marginBottom: 12 }}
          data-testid="open-contract-preview"
        >
          {t("contractPane.open")}
        </Button>
      )}
      <SplitView
        testId="contract-document-layout"
        storageKey="contract-review-side"
        // Narrow enough that the payment and terms cards sit side by side on a laptop.
        defaultStart="38%"
        minStart={360}
        minEnd={420}
        start={
          wide ? (
            <aside className={styles.asideColumn}>
              <Panel as="div" className={styles.aside}>
                {document}
              </Panel>
            </aside>
          ) : null
        }
        end={<div className={styles.main}>{children}</div>}
      />
      <Drawer
        open={open && !wide}
        onClose={() => setOpen(false)}
        size="large"
        title={t("contractPane.title")}
        destroyOnHidden
      >
        {document}
      </Drawer>
    </>
  );
}

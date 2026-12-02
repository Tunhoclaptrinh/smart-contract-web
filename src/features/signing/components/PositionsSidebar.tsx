import { useState } from "react";
import { Button, Tooltip } from "antd";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import type { SlotEditor } from "../hooks/useSlotEditor";
import type { SlotFlag } from "../lib/signature-layout";
import type { SigningScreenConfig } from "../types";
import { LayoutProblems } from "./LayoutProblems";
import { SignedPreviewModal } from "./SignedPreviewModal";
import styles from "./SignaturePositions.module.css";
import { SlotListCard } from "./SlotListCard";
import shared from "./shared.module.css";

interface PositionsSidebarProps {
  contractId: string;
  config: SigningScreenConfig;
  editor: SlotEditor;
  flags: Record<number, SlotFlag>;
  problems: string[];
  canContinue: boolean;
}

/**
 * Right column: step cards, unmet rules and the continue/back footer. Continuing first shows the
 * document as it will look once signed; the positions are saved only when the user confirms there.
 */
export function PositionsSidebar({
  contractId,
  config,
  editor,
  flags,
  problems,
  canContinue,
}: PositionsSidebarProps) {
  const { t } = useTranslation("signing");
  const { save, boxes } = editor;
  const [previewing, setPreviewing] = useState(false);
  const frozen = config.documentFrozen;
  const continueButton = (
    <Button
      type="primary"
      size="small"
      disabled={frozen || !canContinue || save.isPending}
      onClick={() => setPreviewing(true)}
      data-testid="positions-save"
    >
      {t("positions.actions.continue")}
    </Button>
  );

  return (
    <div className={styles.side}>
      <SlotListCard config={config} editor={editor} flags={flags} />

      <LayoutProblems problems={problems} />

      <div className={styles.footer} data-testid="positions-footer">
        <Link
          to={`/contracts/${encodeURIComponent(contractId)}`}
          className={shared.btnSecondary}
        >
          {t("positions.actions.back")}
        </Link>
        {frozen ? (
          <Tooltip title={t("errors.DOCUMENT_FROZEN")}>
            {continueButton}
          </Tooltip>
        ) : (
          continueButton
        )}
      </div>
      <SignedPreviewModal
        contractId={contractId}
        config={config}
        boxes={boxes}
        open={previewing}
        saving={save.isPending}
        onConfirm={() =>
          save.mutate(undefined, { onError: () => setPreviewing(false) })
        }
        onCancel={() => setPreviewing(false)}
      />
    </div>
  );
}

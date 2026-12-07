import "../registerLocales";
import { useTranslation } from "react-i18next";
import { App } from "antd";
import { deleteRow, type HistoryKind } from "../api";
import { problemOf } from "../lib/draftForm";
import { useErrorText } from "../lib/errorText";

/**
 * Asks before deleting a template or catalogue row made by mistake, then deletes it: a success
 * message and `onDone`, or the service's reason (seed row, still used) when it refuses.
 */
export function useConfirmDelete() {
  const { t } = useTranslation("contracts");
  const { modal, message } = App.useApp();
  const errorText = useErrorText();
  return (
    kind: Exclude<HistoryKind, "contract-types">,
    id: string,
    name: string,
    onDone: () => void,
  ) =>
    modal.confirm({
      title: t("remove.title", { name }),
      content: t("remove.content"),
      okText: t("remove.ok"),
      okButtonProps: { danger: true },
      cancelText: t("remove.cancel"),
      onOk: async () => {
        try {
          await deleteRow(kind, id);
          void message.success(t("remove.done", { name }));
          onDone();
        } catch (error) {
          void message.error(errorText(problemOf(error).code));
        }
      },
    });
}

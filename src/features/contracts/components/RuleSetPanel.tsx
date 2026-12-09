import "../registerLocales";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  App,
  Button,
  Select,
  Space,
  Tag,
  Tooltip,
  Typography,
} from "antd";
import { listTemplates, patchContract } from "../api";
import { useRereadOnConflict } from "../hooks/useRereadOnConflict";
import { ruleSetOptions } from "../lib/digitize";
import { problemOf } from "../lib/draftForm";
import { useErrorText } from "../lib/errorText";
import type { Contract } from "../types";
import styles from "./RuleSetPanel.module.css";

/**
 * The rule set the contract follows when it runs (decision, TV5). Instead of
 * per-contract rules, the contract pins one rule set of a template of the same type, its version chosen
 * by the service (`PATCH /contracts/{id}` with `ruleSetId`, 422 INVALID_OPTION otherwise).
 */
export function RuleSetPanel({
  contract,
  locked,
}: {
  contract: Contract;
  locked: boolean;
}) {
  const { t } = useTranslation("contracts");
  const { t: td } = useTranslation("domain");
  const { message } = App.useApp();
  const errorText = useErrorText();
  const queryClient = useQueryClient();
  const templates = useQuery({
    queryKey: ["contract-templates"],
    queryFn: listTemplates,
  });
  const options = ruleSetOptions(
    templates.data?.contractTemplates ?? [],
    contract.type,
  );
  const [chosen, setChosen] = useState(contract.ruleSetId);
  const reread = useRereadOnConflict(["contract", contract.id]);
  const save = useMutation({
    mutationFn: () =>
      patchContract(contract.id, contract.version, { ruleSetId: chosen }),
    onSuccess: (saved) => {
      queryClient.setQueryData(["contract", contract.id], saved);
      void message.success(t("digitize.ruleSet.saved"));
    },
    onError: reread,
  });
  const label = (id?: string) =>
    id ? td(`ruleSet.${id}`, { defaultValue: id }) : t("digitize.ruleSet.none");

  return (
    <Space orientation="vertical" size={12} style={{ width: "100%" }}>
      <Typography.Title level={5} style={{ margin: 0 }}>
        {t("digitize.ruleSet.title")}
      </Typography.Title>
      <Typography.Text type="secondary">
        {t("digitize.ruleSet.hint")}
      </Typography.Text>
      <div className={styles.ruleSet} data-testid="rule-set-current">
        <Tooltip title={contract.ruleSetId}>
          <span className={styles.ruleSetName}>
            {label(contract.ruleSetId)}
          </span>
        </Tooltip>

        {contract.ruleSetVersion ? (
          <Tag bordered={false} color="blue">
            {t("digitize.ruleSet.version", {
              version: contract.ruleSetVersion,
            })}
          </Tag>
        ) : null}
      </div>
      {save.isError ? (
        <Alert
          type="error"
          showIcon
          data-testid="rule-set-error"
          title={errorText(problemOf(save.error).code)}
        />
      ) : null}
      {/* Nothing to choose when the type has one rule set: the current one is all there is. */}
      {locked ||
      (options.length <= 1 && options[0] === contract.ruleSetId) ? null : (
        <Space wrap>
          <Select
            value={chosen}
            onChange={setChosen}
            loading={templates.isPending}
            style={{ minWidth: 260 }}
            aria-label={t("digitize.ruleSet.pick")}
            placeholder={t("digitize.ruleSet.pick")}
            options={options.map((id) => ({
              value: id,
              label: `${label(id)} · ${id}`,
            }))}
            data-testid="rule-set-select"
          />
          <Button
            type="primary"
            disabled={!chosen || chosen === contract.ruleSetId}
            loading={save.isPending}
            onClick={() => save.mutate()}
            data-testid="rule-set-save"
          >
            {t("digitize.ruleSet.save")}
          </Button>
        </Space>
      )}
    </Space>
  );
}

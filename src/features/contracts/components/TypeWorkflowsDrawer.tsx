import "../registerLocales";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation } from "@tanstack/react-query";
import {
  Alert,
  App,
  Button,
  Drawer,
  Empty,
  Flex,
  Space,
  Tag,
  Typography,
} from "antd";
import {
  EditOutlined,
  PlusOutlined,
  StarOutlined,
  HistoryOutlined,
  DeleteOutlined,
  CopyOutlined,
} from "@ant-design/icons";
import { ToneTag } from "@/shared/ui/ToneTag";
import { HistoryDrawer, type HistoryTarget } from "./HistoryDrawer";
import { updateContractType, updateWorkflow } from "../api";
import { problemOf } from "../lib/draftForm";
import { useErrorText } from "../lib/errorText";
import { useConfirmDelete } from "../hooks/useConfirmDelete";
import { usePermission } from "@/shared/auth/Can";
import type { ContractTypeRow, MilestoneDefault, Workflow } from "../types";
import { useEvidenceTypes } from "../hooks/useCatalog";
import { EvidenceTypesModal } from "./EvidenceTypes";
import { MilestoneTypesModal } from "./MilestoneTypes";
import { WorkflowEditor } from "./WorkflowEditor";
import { useOwnership } from "../hooks/useOwnership";

/**
 * The milestone templates of one contract type, opened from the type's row: the administrator
 * adds one by ticking the milestones of the type's rule set, edits it, picks which one a new draft
 * starts from, and retires those no longer offered; the milestone types of the rule set are
 * managed from here too. The first template of a new type is opened at once (`startWithNew`).
 */
export function TypeWorkflowsDrawer({
  type,
  workflows,
  milestones,
  canCreate,
  canEdit,
  startWithNew = false,
  onClose,
  onChanged,
}: {
  type: ContractTypeRow | undefined;
  /** Every template the administration sees, retired ones included. */
  workflows: Workflow[];
  milestones: MilestoneDefault[];
  canCreate: boolean;
  canEdit: boolean;
  startWithNew?: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { t } = useTranslation("contracts");
  const { t: tp } = useTranslation("platform");
  const { t: td } = useTranslation("domain");
  const { message } = App.useApp();
  const errorText = useErrorText();
  const canDelete = usePermission("milestone-templates:delete");
  const confirmDelete = useConfirmDelete();
  // undefined: closed; null: a new template; a row: editing it.
  const [editing, setEditing] = useState<Workflow | null | undefined>(
    startWithNew && canCreate ? null : undefined,
  );
  const [copyOf, setCopyOf] = useState<Workflow>();
  const ownership = useOwnership();
  const [history, setHistory] = useState<HistoryTarget>();
  const [typesOpen, setTypesOpen] = useState(false);
  const [evidenceOpen, setEvidenceOpen] = useState(false);
  const evidence = useEvidenceTypes();
  const own = workflows.filter((w) => w.contractType === type?.code);
  // The service starts a draft from the chosen default, else the first active one.
  const defaultId =
    own.find((w) => w.id === type?.defaultWorkflowId && w.active)?.id ??
    own.filter((w) => w.active).sort((a, b) => a.id.localeCompare(b.id))[0]?.id;
  const onError = (error: unknown) =>
    void message.error(errorText(problemOf(error).code));
  const makeDefault = useMutation({
    mutationFn: (row: Workflow) =>
      updateContractType(type!.code, type!.version, {
        defaultWorkflowId: row.id,
      }),
    onSuccess: () => {
      onChanged();
      void message.success(t("catalog.workflows.defaultSaved"));
    },
    onError,
  });
  const toggle = useMutation({
    mutationFn: (row: Workflow) =>
      updateWorkflow(row.id, row.version, { active: !row.active }),
    onSuccess: onChanged,
    onError,
  });

  return (
    <Drawer
      open={!!type}
      width={720}
      onClose={onClose}
      title={type ? t("catalog.workflows.of", { name: type.name }) : null}
      extra={
        canCreate ? (
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => {
              setCopyOf(undefined);
              setEditing(null);
            }}
            data-testid="workflow-add"
          >
            {t("catalog.workflows.create")}
          </Button>
        ) : null
      }
    >
      {type ? (
        <Space orientation="vertical" size={12} style={{ width: "100%" }}>
          <Alert
            type="info"
            showIcon
            title={t("catalog.workflows.drawerHint", {
              ruleSet: `${type.ruleSetId} · ${type.ruleSetVersion}`,
            })}
            action={
              <Space orientation="vertical" size={4}>
                <Button
                  size="small"
                  block
                  onClick={() => setTypesOpen(true)}
                  data-testid="milestone-types-open"
                >
                  {t("catalog.milestoneTypes.open", {
                    count: milestones.length,
                  })}
                </Button>
                <Button
                  size="small"
                  block
                  onClick={() => setEvidenceOpen(true)}
                  data-testid="evidence-types-open"
                >
                  {t("catalog.evidenceTypes.open", {
                    count: evidence.rows.filter((row) => row.active).length,
                  })}
                </Button>
              </Space>
            }
          />
          {own.length ? (
            own.map((row) => (
              <div
                key={row.id}
                data-testid={`workflow-${row.id}`}
                style={{
                  border: "1px solid var(--ant-color-border-secondary)",
                  borderRadius: 8,
                  padding: 12,
                }}
              >
                <Flex justify="space-between" align="start" gap={8} wrap>
                  <div>
                    <Typography.Text strong>{row.name}</Typography.Text>{" "}
                    <Typography.Text type="secondary">{row.id}</Typography.Text>
                    {ownership.tag(row)}
                    <div style={{ marginTop: 4 }}>
                      {row.id === defaultId ? (
                        <Tag bordered={false} color="blue">
                          {t("catalog.workflows.default")}
                        </Tag>
                      ) : null}
                      <ToneTag tone={row.active ? "success" : "neutral"}>
                        {t(
                          row.active ? "templates.active" : "templates.retired",
                        )}
                      </ToneTag>
                    </div>
                  </div>
                  {!ownership.mine(row) ? (
                    // A shared template stays the platform's: a company copies it, then edits.
                    canCreate ? (
                      <Button
                        size="small"
                        icon={<CopyOutlined />}
                        onClick={() => {
                          setCopyOf(row);
                          setEditing(null);
                        }}
                        data-testid={`workflow-copy-${row.id}`}
                      >
                        {t("ownership.copy")}
                      </Button>
                    ) : null
                  ) : canEdit ? (
                    <Space size={4} wrap>
                      <Button
                        size="small"
                        icon={<EditOutlined />}
                        onClick={() => setEditing(row)}
                      >
                        {tp("edit")}
                      </Button>
                      <Button
                        size="small"
                        icon={<HistoryOutlined />}
                        onClick={() =>
                          setHistory({
                            kind: "workflows",
                            id: row.id,
                            name: row.name,
                          })
                        }
                      >
                        {t("history.open")}
                      </Button>
                      {row.active &&
                      row.id !== defaultId &&
                      type &&
                      ownership.mine(type) ? (
                        <Button
                          size="small"
                          icon={<StarOutlined />}
                          loading={makeDefault.isPending}
                          onClick={() => makeDefault.mutate(row)}
                        >
                          {t("catalog.workflows.makeDefault")}
                        </Button>
                      ) : null}
                      {canDelete &&
                      row.origin === "APP" &&
                      row.id !== defaultId ? (
                        <Button
                          size="small"
                          danger
                          icon={<DeleteOutlined />}
                          onClick={() =>
                            confirmDelete(
                              "workflows",
                              row.id,
                              row.name,
                              onChanged,
                            )
                          }
                        >
                          {t("remove.ok")}
                        </Button>
                      ) : null}
                      {row.id !== defaultId ? (
                        <Button
                          size="small"
                          loading={toggle.isPending}
                          onClick={() => toggle.mutate(row)}
                        >
                          {t(
                            row.active
                              ? "templates.retire"
                              : "templates.restore",
                          )}
                        </Button>
                      ) : null}
                    </Space>
                  ) : null}
                </Flex>
                <Typography.Paragraph
                  type="secondary"
                  style={{ margin: "8px 0 0" }}
                >
                  {row.stages
                    .map(
                      (stage) =>
                        `${td(`milestoneType.${stage.type}`, { defaultValue: stage.name })} ${Number(stage.paymentPercent)}%`,
                    )
                    .join(" → ")}
                </Typography.Paragraph>
              </div>
            ))
          ) : (
            <Empty description={t("catalog.workflows.empty")} />
          )}
          <MilestoneTypesModal
            ruleSetId={type.ruleSetId}
            open={typesOpen}
            canCreate={canCreate}
            canEdit={canEdit}
            onClose={() => setTypesOpen(false)}
            onChanged={onChanged}
          />
          <EvidenceTypesModal
            open={evidenceOpen}
            canCreate={canCreate && ownership.platform}
            canEdit={canEdit && ownership.platform}
            onClose={() => setEvidenceOpen(false)}
          />
          <WorkflowEditor
            key={
              editing === undefined
                ? "closed"
                : (editing?.id ?? `new-${copyOf?.id ?? ""}`)
            }
            type={type}
            editing={editing}
            copyOf={editing === null ? copyOf : undefined}
            milestones={milestones}
            takenIds={workflows.map((w) => w.id)}
            canAddType={canCreate}
            onTypesChanged={onChanged}
            onClose={() => {
              setEditing(undefined);
              setCopyOf(undefined);
            }}
            onSaved={() => {
              setEditing(undefined);
              setCopyOf(undefined);
              onChanged();
              void message.success(t("catalog.workflows.saved"));
            }}
          />
        </Space>
      ) : null}
      <HistoryDrawer target={history} onClose={() => setHistory(undefined)} />
    </Drawer>
  );
}

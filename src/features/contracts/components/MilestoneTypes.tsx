import "../registerLocales";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  Alert,
  App,
  Button,
  Col,
  Form,
  Input,
  InputNumber,
  Modal,
  Row,
  Switch,
  Table,
  Typography,
} from "antd";
import {
  EditOutlined,
  PlusOutlined,
  HistoryOutlined,
  DeleteOutlined,
} from "@ant-design/icons";
import { FormModal } from "@scw/ui";
import { PageState } from "@/shared/ui/PageState";
import { ToneTag } from "@/shared/ui/ToneTag";
import { HistoryDrawer, type HistoryTarget } from "./HistoryDrawer";
import {
  createMilestoneType,
  listMilestoneTypes,
  updateMilestoneType,
  type MilestoneTypeInput,
} from "../api";
import { problemOf } from "../lib/draftForm";
import { useErrorText } from "../lib/errorText";
import { useConfirmDelete } from "../hooks/useConfirmDelete";
import { usePermission } from "@/shared/auth/Can";
import { useOwnership } from "../hooks/useOwnership";
import { useEvidenceTypes } from "../hooks/useCatalog";
import { CUSTOM_MILESTONE, type MilestoneTypeRow } from "../types";
import { EvidenceSelect } from "./EvidenceTypes";
import { catalogRules } from "../lib/catalog";

type FormValues = Omit<MilestoneTypeInput, "ruleSetId">;

/**
 * Adding or editing one milestone type of a rule set (`/templates/milestone-types`): its code (a
 * scope of the rule set in decision, TV5), the name drafters read, and what a stage of it starts
 * with. Decision must hold rules for a new code, which the form says plainly.
 */
export function MilestoneTypeForm({
  ruleSetId,
  editing,
  canAddEvidence = false,
  onClose,
  onSaved,
}: {
  ruleSetId: string;
  /** Whether the document list ends with adding a document type (`milestone-templates:create`). */
  canAddEvidence?: boolean;
  /** undefined: closed; null: a new type; a row: editing it. */
  editing: MilestoneTypeRow | null | undefined;
  onClose: () => void;
  onSaved: (saved: MilestoneTypeRow) => void;
}) {
  const { t } = useTranslation("contracts");
  const { t: tp } = useTranslation("platform");
  const errorText = useErrorText();
  const save = useMutation({
    mutationFn: (values: FormValues) =>
      editing
        ? updateMilestoneType(editing.id, editing.version, {
            name: values.name,
            description: values.description ?? "",
            eventTypes: values.eventTypes,
            latePenalty: values.latePenalty,
            offsetDays: values.offsetDays,
            active: values.active,
          })
        : createMilestoneType({ ...values, ruleSetId }),
    onSuccess: (saved) => {
      onSaved(saved);
      save.reset();
    },
  });
  const initialValues = useMemo<Partial<FormValues>>(
    () =>
      editing
        ? {
            type: editing.type,
            name: editing.name,
            description: editing.description,
            eventTypes: editing.eventTypes,
            latePenalty: editing.latePenalty,
            offsetDays: editing.offsetDays,
            active: editing.active,
          }
        : { eventTypes: [], latePenalty: true, offsetDays: 30, active: true },
    [editing],
  );
  const problem = save.isError ? problemOf(save.error) : null;
  const required = { required: true, message: t("errors.REQUIRED") };
  const rules = catalogRules(t);
  return (
    <FormModal<FormValues>
      open={editing !== undefined}
      width={720}
      title={t(
        editing
          ? "catalog.milestoneTypes.edit"
          : "catalog.milestoneTypes.create",
      )}
      initialValues={initialValues}
      loading={save.isPending}
      onClose={() => {
        onClose();
        save.reset();
      }}
      onSubmit={async (values) => {
        await save.mutateAsync(values);
      }}
    >
      {() => (
        <div data-testid="milestone-type-form">
          {problem ? (
            <Typography.Paragraph
              type="danger"
              data-testid="milestone-type-error"
            >
              {[problem.code, ...Object.values(problem.fields ?? {})]
                .filter((code, index, all) => all.indexOf(code) === index)
                .map((code) => errorText(code))
                .join(" · ")}
            </Typography.Paragraph>
          ) : null}
          {!editing ? (
            <Alert
              type="warning"
              showIcon
              style={{ marginBottom: 16 }}
              title={t("catalog.milestoneTypes.decisionHint", { ruleSetId })}
            />
          ) : null}
          <Row gutter={16}>
            <Col xs={24} md={10}>
              <Form.Item
                name="type"
                label={tp("fields.code")}
                tooltip={t("catalog.milestoneTypes.codeHint")}
                rules={[
                  required,
                  {
                    pattern: /^[A-Z][A-Z0-9_]{1,39}$/,
                    message: t("catalog.codeFormat"),
                  },
                ]}
                normalize={(value: string) => value?.toUpperCase()}
              >
                <Input disabled={!!editing} placeholder="INSTALLATION" />
              </Form.Item>
            </Col>
            <Col xs={24} md={14}>
              <Form.Item
                name="name"
                label={tp("fields.name")}
                rules={rules.name}
              >
                <Input maxLength={120} placeholder="Lắp đặt" />
              </Form.Item>
            </Col>
            <Col xs={24}>
              <Form.Item
                name="description"
                label={tp("fields.description")}
                rules={rules.description}
                extra={t("catalog.milestoneTypes.descriptionHint")}
              >
                <Input.TextArea
                  maxLength={1000}
                  autoSize={{ minRows: 2, maxRows: 5 }}
                />
              </Form.Item>
            </Col>
            <Col xs={24}>
              <Form.Item
                name="eventTypes"
                label={t("catalog.workflows.events")}
                rules={[required]}
              >
                <EvidenceSelect
                  maxCount={6}
                  canAdd={canAddEvidence}
                  testId="milestone-type-events"
                />
              </Form.Item>
            </Col>
            <Col xs={12} md={8}>
              <Form.Item
                name="offsetDays"
                label={t("catalog.workflows.offsetDays")}
                tooltip={t("catalog.milestoneTypes.offsetHint")}
                rules={[required]}
              >
                <InputNumber min={0} max={3650} style={{ width: "100%" }} />
              </Form.Item>
            </Col>
            <Col xs={6} md={8}>
              <Form.Item
                name="latePenalty"
                label={t("catalog.workflows.latePenalty")}
                valuePropName="checked"
              >
                <Switch />
              </Form.Item>
            </Col>
            <Col xs={6} md={8}>
              <Form.Item
                name="active"
                label={tp("fields.active")}
                valuePropName="checked"
              >
                <Switch />
              </Form.Item>
            </Col>
          </Row>
        </div>
      )}
    </FormModal>
  );
}

/**
 * The milestone types of a rule set, opened from a contract type's milestone templates: the list
 * every template ticks from, with adding, editing and retiring.
 */
export function MilestoneTypesModal({
  ruleSetId,
  open,
  canCreate,
  canEdit,
  onClose,
  onChanged,
}: {
  ruleSetId: string;
  open: boolean;
  canCreate: boolean;
  canEdit: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { t } = useTranslation("contracts");
  const { t: tp } = useTranslation("platform");
  const { t: td } = useTranslation("domain");
  const { message } = App.useApp();
  const errorText = useErrorText();
  const [editing, setEditing] = useState<MilestoneTypeRow | null>();
  const [history, setHistory] = useState<HistoryTarget>();
  const canDelete = usePermission("milestone-templates:delete");
  const ownership = useOwnership();
  const confirmDelete = useConfirmDelete();
  // Registers the catalogue's document names for the table below.
  useEvidenceTypes();
  const rows = useQuery({
    queryKey: ["contract-milestone-types", ruleSetId, canEdit],
    queryFn: () => listMilestoneTypes(ruleSetId, canEdit),
    enabled: open,
  });
  const toggle = useMutation({
    mutationFn: (row: MilestoneTypeRow) =>
      updateMilestoneType(row.id, row.version, { active: !row.active }),
    onSuccess: () => {
      void rows.refetch();
      onChanged();
    },
    onError: (error) => void message.error(errorText(problemOf(error).code)),
  });
  return (
    <Modal
      open={open}
      width={900}
      onCancel={onClose}
      footer={null}
      title={t("catalog.milestoneTypes.title", { ruleSetId })}
    >
      <div data-testid="milestone-types">
        {canCreate ? (
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => setEditing(null)}
            style={{ marginBottom: 12 }}
          >
            {t("catalog.milestoneTypes.create")}
          </Button>
        ) : null}
        {rows.isError ? (
          // A failed read is not an empty catalogue: say so and offer to read again.
          <PageState kind="error" onRetry={() => void rows.refetch()} />
        ) : (
          <Table<MilestoneTypeRow>
            size="small"
            rowKey="id"
            loading={rows.isPending}
            dataSource={rows.data?.milestoneTypes ?? []}
            pagination={false}
            scroll={{ x: 760 }}
            columns={[
              {
                key: "name",
                dataIndex: "name",
                title: tp("fields.name"),
                render: (name: string, row: MilestoneTypeRow) => (
                  <>
                    {name}
                    {ownership.tag(row)}
                  </>
                ),
              },
              { key: "type", dataIndex: "type", title: tp("fields.code") },
              {
                key: "events",
                title: t("catalog.workflows.events"),
                render: (_: unknown, row) =>
                  (row.eventTypes ?? [])
                    .map((e) => td(`eventType.${e}`))
                    .join(", "),
              },
              {
                key: "penalty",
                dataIndex: "latePenalty",
                title: t("catalog.workflows.latePenalty"),
                render: (on: boolean) => tp(on ? "yes" : "no"),
              },
              {
                key: "active",
                dataIndex: "active",
                title: tp("fields.active"),
                render: (on: boolean) => (
                  <ToneTag tone={on ? "success" : "neutral"}>
                    {t(on ? "templates.active" : "templates.retired")}
                  </ToneTag>
                ),
              },
              ...(canEdit
                ? [
                    {
                      key: "actions",
                      width: 340,
                      render: (_: unknown, row: MilestoneTypeRow) => (
                        <>
                          <Button
                            size="small"
                            type="link"
                            icon={<HistoryOutlined />}
                            onClick={() =>
                              setHistory({
                                kind: "milestone-types",
                                id: row.id,
                                name: row.name,
                              })
                            }
                          >
                            {t("history.open")}
                          </Button>
                          {ownership.mine(row) ? (
                            <>
                              <Button
                                size="small"
                                type="link"
                                icon={<EditOutlined />}
                                onClick={() => setEditing(row)}
                              >
                                {tp("edit")}
                              </Button>
                              <Button
                                size="small"
                                type="link"
                                disabled={toggle.isPending}
                                onClick={() => toggle.mutate(row)}
                              >
                                {t(
                                  row.active
                                    ? "templates.retire"
                                    : "templates.restore",
                                )}
                              </Button>
                            </>
                          ) : null}
                          {canDelete &&
                          ownership.mine(row) &&
                          row.origin === "APP" &&
                          row.type !== CUSTOM_MILESTONE ? (
                            <Button
                              size="small"
                              type="link"
                              danger
                              icon={<DeleteOutlined />}
                              onClick={() =>
                                confirmDelete(
                                  "milestone-types",
                                  row.id,
                                  row.name,
                                  () => {
                                    void rows.refetch();
                                    onChanged();
                                  },
                                )
                              }
                            >
                              {t("remove.ok")}
                            </Button>
                          ) : null}
                        </>
                      ),
                    },
                  ]
                : []),
            ]}
          />
        )}
      </div>
      <MilestoneTypeForm
        key={editing === undefined ? "closed" : (editing?.id ?? "new")}
        ruleSetId={ruleSetId}
        editing={editing}
        canAddEvidence={canCreate}
        onClose={() => setEditing(undefined)}
        onSaved={() => {
          setEditing(undefined);
          void rows.refetch();
          onChanged();
          void message.success(t("catalog.milestoneTypes.saved"));
        }}
      />
      <HistoryDrawer target={history} onClose={() => setHistory(undefined)} />
    </Modal>
  );
}

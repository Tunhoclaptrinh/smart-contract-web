import "../registerLocales";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  App,
  Button,
  Col,
  Form,
  Input,
  Modal,
  Radio,
  Row,
  Select,
  Switch,
  Table,
  Tooltip,
  Typography,
  type SelectProps,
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
  createEvidenceType,
  updateEvidenceType,
  type EvidenceTypeInput,
} from "../api";
import { useEvidenceTypes } from "../hooks/useCatalog";
import { problemOf } from "../lib/draftForm";
import { useErrorText } from "../lib/errorText";
import { useConfirmDelete } from "../hooks/useConfirmDelete";
import { usePermission } from "@/shared/auth/Can";
import { isEvaluated } from "../lib/members";
import { useOwnership } from "../hooks/useOwnership";
import type { EvidenceTypeRow, Party } from "../types";
import { catalogRules } from "../lib/catalog";

const PARTIES: Party[] = ["BUYER", "SUPPLIER"];

/** Every read of the catalogue (drafting and administration) sees a saved change. */
function useRefreshEvidence() {
  const client = useQueryClient();
  return () =>
    client.invalidateQueries({ queryKey: ["contract-evidence-types"] });
}

/**
 * Adding a document type (`/templates/evidence-types`), or renaming and retiring one: its code
 * and the party that submits it never change, since signed contracts and members rely on them.
 */
export function EvidenceTypeForm({
  editing,
  onClose,
  onSaved,
}: {
  /** undefined: closed; null: a new type; a row: editing it. */
  editing: EvidenceTypeRow | null | undefined;
  onClose: () => void;
  onSaved: (saved: EvidenceTypeRow) => void;
}) {
  const { t } = useTranslation("contracts");
  const { t: tp } = useTranslation("platform");
  const { t: td } = useTranslation("domain");
  const errorText = useErrorText();
  const refresh = useRefreshEvidence();
  const save = useMutation({
    mutationFn: (values: EvidenceTypeInput) =>
      editing
        ? updateEvidenceType(editing.type, editing.version, {
            name: values.name,
            description: values.description ?? "",
            active: values.active,
          })
        : createEvidenceType(values),
    onSuccess: (saved) => {
      void refresh();
      onSaved(saved);
      save.reset();
    },
  });
  const initialValues = useMemo<Partial<EvidenceTypeInput>>(
    () =>
      editing
        ? {
            type: editing.type,
            name: editing.name,
            description: editing.description,
            side: editing.side,
            active: editing.active,
          }
        : { active: true },
    [editing],
  );
  const problem = save.isError ? problemOf(save.error) : null;
  const required = { required: true, message: t("errors.REQUIRED") };
  const rules = catalogRules(t);
  return (
    <FormModal<EvidenceTypeInput>
      open={editing !== undefined}
      width={640}
      title={t(
        editing ? "catalog.evidenceTypes.edit" : "catalog.evidenceTypes.create",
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
        <div data-testid="evidence-type-form">
          {problem ? (
            <Typography.Paragraph
              type="danger"
              data-testid="evidence-type-error"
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
              title={t("catalog.evidenceTypes.hint")}
            />
          ) : null}
          <Row gutter={16}>
            <Col xs={24} md={10}>
              <Form.Item
                name="type"
                label={tp("fields.code")}
                tooltip={t("catalog.evidenceTypes.codeHint")}
                rules={[
                  required,
                  {
                    pattern: /^[A-Z][A-Z0-9_]{1,39}$/,
                    message: t("catalog.codeFormat"),
                  },
                ]}
                normalize={(value: string) => value?.toUpperCase()}
              >
                <Input disabled={!!editing} placeholder="SITE_REPORT" />
              </Form.Item>
            </Col>
            <Col xs={24} md={14}>
              <Form.Item
                name="name"
                label={tp("fields.name")}
                rules={rules.name}
              >
                <Input maxLength={120} placeholder="Biên bản hiện trường" />
              </Form.Item>
            </Col>
            <Col xs={24} md={14}>
              <Form.Item
                name="side"
                label={t("catalog.evidenceTypes.side")}
                tooltip={t("catalog.evidenceTypes.sideHint")}
                rules={[required]}
              >
                <Radio.Group
                  disabled={!!editing}
                  options={PARTIES.map((value) => ({
                    value,
                    label: td(`side.${value}`),
                  }))}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={10}>
              <Form.Item
                name="active"
                label={tp("fields.active")}
                valuePropName="checked"
              >
                <Switch />
              </Form.Item>
            </Col>
            <Col xs={24}>
              <Form.Item name="description" label={tp("fields.description")}>
                <Input maxLength={1000} />
              </Form.Item>
            </Col>
          </Row>
        </div>
      )}
    </FormModal>
  );
}

/**
 * The documents a milestone may ask for, as a multiple select over the evidence catalogue (those
 * already chosen stay offered even when retired). With `canAdd`, the list ends with adding a new
 * document type, which is chosen at once.
 */
export function EvidenceSelect({
  value,
  onChange,
  canAdd = false,
  testId,
  ...rest
}: {
  value?: string[];
  onChange?: (value: string[]) => void;
  canAdd?: boolean;
  testId?: string;
} & Omit<SelectProps<string[]>, "value" | "onChange" | "options" | "mode">) {
  const { t } = useTranslation("contracts");
  const evidence = useEvidenceTypes();
  // Only the platform adds document types: evidence and decision know a fixed set (TV4, TV5).
  const { platform } = useOwnership();
  const canAddType = canAdd && platform;
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState(false);
  return (
    <>
      <Select<string[]>
        {...rest}
        mode="multiple"
        value={value}
        open={open}
        onOpenChange={setOpen}
        onChange={onChange}
        options={evidence.options(undefined, value ?? [])}
        popupRender={(menu) => (
          <>
            {menu}
            {canAddType ? (
              <Button
                type="link"
                icon={<PlusOutlined />}
                block
                style={{ justifyContent: "flex-start" }}
                onClick={() => {
                  setOpen(false);
                  setAdding(true);
                }}
                data-testid={testId ? `${testId}-add` : undefined}
              >
                {t("catalog.evidenceTypes.create")}
              </Button>
            ) : null}
          </>
        )}
      />
      {adding ? (
        <EvidenceTypeForm
          editing={null}
          onClose={() => setAdding(false)}
          onSaved={(saved) => {
            setAdding(false);
            onChange?.([...(value ?? []), saved.type]);
          }}
        />
      ) : null}
    </>
  );
}

/** The document types, opened from a contract type's milestone templates: add, rename, retire. */
export function EvidenceTypesModal({
  open,
  canCreate,
  canEdit,
  onClose,
}: {
  open: boolean;
  canCreate: boolean;
  canEdit: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation("contracts");
  const { t: tp } = useTranslation("platform");
  const { t: td } = useTranslation("domain");
  const { message } = App.useApp();
  const errorText = useErrorText();
  const refresh = useRefreshEvidence();
  const [editing, setEditing] = useState<EvidenceTypeRow | null>();
  const [history, setHistory] = useState<HistoryTarget>();
  const canDelete = usePermission("milestone-templates:delete");
  const confirmDelete = useConfirmDelete();
  const { query, rows } = useEvidenceTypes(canEdit);
  const toggle = useMutation({
    mutationFn: (row: EvidenceTypeRow) =>
      updateEvidenceType(row.type, row.version, { active: !row.active }),
    onSuccess: () => void refresh(),
    onError: (error) => void message.error(errorText(problemOf(error).code)),
  });
  return (
    <Modal
      open={open}
      width={860}
      onCancel={onClose}
      footer={null}
      title={t("catalog.evidenceTypes.title")}
    >
      <div data-testid="evidence-types">
        {canCreate ? (
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => setEditing(null)}
            style={{ marginBottom: 12 }}
          >
            {t("catalog.evidenceTypes.create")}
          </Button>
        ) : null}
        {query.isError ? (
          // A failed read is not an empty catalogue: say so and offer to read again.
          <PageState kind="error" onRetry={() => void query.refetch()} />
        ) : (
          <Table<EvidenceTypeRow>
            size="small"
            rowKey="type"
            loading={query.isPending}
            dataSource={rows}
            pagination={false}
            scroll={{ x: 680 }}
            columns={[
              {
                key: "name",
                dataIndex: "name",
                title: tp("fields.name"),
                render: (name: string, row: EvidenceTypeRow) => (
                  <>
                    {name}
                    {isEvaluated(row.type) ? null : (
                      <Tooltip
                        title={t("catalog.evidenceTypes.notEvaluatedHint")}
                      >
                        <span
                          style={{ marginLeft: 8 }}
                          data-testid="evidence-not-evaluated"
                        >
                          <ToneTag tone="warning">
                            {t("catalog.evidenceTypes.notEvaluated")}
                          </ToneTag>
                        </span>
                      </Tooltip>
                    )}
                  </>
                ),
              },
              { key: "type", dataIndex: "type", title: tp("fields.code") },
              {
                key: "side",
                dataIndex: "side",
                title: t("catalog.evidenceTypes.side"),
                render: (side: Party) => td(`side.${side}`),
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
                      render: (_: unknown, row: EvidenceTypeRow) => (
                        <>
                          <Button
                            size="small"
                            type="link"
                            icon={<HistoryOutlined />}
                            onClick={() =>
                              setHistory({
                                kind: "evidence-types",
                                id: row.type,
                                name: row.name,
                              })
                            }
                          >
                            {t("history.open")}
                          </Button>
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
                          {canDelete && row.origin === "APP" ? (
                            <Button
                              size="small"
                              type="link"
                              danger
                              icon={<DeleteOutlined />}
                              onClick={() =>
                                confirmDelete(
                                  "evidence-types",
                                  row.type,
                                  row.name,
                                  () => void refresh(),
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
      <EvidenceTypeForm
        key={editing === undefined ? "closed" : (editing?.type ?? "new")}
        editing={editing}
        onClose={() => setEditing(undefined)}
        onSaved={() => {
          setEditing(undefined);
          void message.success(t("catalog.evidenceTypes.saved"));
        }}
      />
      <HistoryDrawer target={history} onClose={() => setHistory(undefined)} />
    </Modal>
  );
}

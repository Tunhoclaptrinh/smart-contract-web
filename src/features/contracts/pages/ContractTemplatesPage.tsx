import "../registerLocales";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  App,
  Col,
  Form,
  Input,
  InputNumber,
  Row,
  Select,
  Switch,
  Tag,
  Tooltip,
  Typography,
} from "antd";
import {
  EditOutlined,
  EyeOutlined,
  HistoryOutlined,
  DeleteOutlined,
  CopyOutlined,
  EyeInvisibleOutlined,
} from "@ant-design/icons";
import {
  DataTable,
  DetailModal,
  FormModal,
  PageContainer,
  type FilterConfig,
} from "@scw/ui";
import { usePermission, withPermission } from "@/shared/auth/Can";
import { useOwnership } from "../hooks/useOwnership";
import { AppPage } from "@/shared/layout/AppPage";
import { Money } from "@/shared/ui/Money";
import { MoneyInput } from "@/shared/ui/MoneyInput";
import { formatDateTime } from "@/shared/lib/format";
import { OriginTag } from "@/shared/ui/DomainTags";
import { PageState } from "@/shared/ui/PageState";
import { TechnicalDetails } from "@/shared/ui/TechnicalInfo";
import { TableRowActions } from "@/shared/ui/TableRowActions";
import { HistoryDrawer, type HistoryTarget } from "../components/HistoryDrawer";
import { SigningRolePicker } from "@/shared/ui/SigningRolePicker";
import { ToneTag } from "@/shared/ui/ToneTag";
import {
  createTemplate,
  listTemplatesForAdmin,
  setTemplateActive,
  setTemplateHidden,
  updateTemplate,
  type TemplateInput,
} from "../api";
import { problemOf } from "../lib/draftForm";
import { useErrorText } from "../lib/errorText";
import { useConfirmDelete } from "../hooks/useConfirmDelete";
import { ruleSetChoices } from "../lib/templates";
import { useContractTypes } from "../hooks/useCatalog";
import { TemplateSchedule } from "../components/TemplateSchedule";
import type {
  ApprovalPolicy,
  ContractTemplate,
  ContractType,
  Workflow,
} from "../types";

const POLICIES: ApprovalPolicy[] = [
  "AUTO_IF_ALL_CONDITIONS",
  "SINGLE_BUYER_APPROVAL",
  "DUAL_APPROVAL",
  "FINANCE_PLUS_OWNER",
];

type FormValues = TemplateInput;

/**
 * Contract templates (ported from CodeCash `/platform/contract-templates`, `admin-contract-templates`
 * and `admin-template-editor`): the signing order and default terms every company drafts from. The
 * system administrator adds and edits them (`POST`, `PATCH /templates`); drafters may read them.
 * A draft copies its template when created, so an edit never changes existing contracts.
 */
function ContractTemplatesPage() {
  const contractTypes = useContractTypes();
  /** The schedule a template starts a draft from: its own, else its type's default. */
  const scheduleFor = (template: ContractTemplate) => {
    const id =
      template.workflowId ??
      contractTypes.types.find((row) => row.code === template.contractType)
        ?.defaultWorkflowId;
    return templates.data?.workflows.find((row) => row.id === id);
  };
  // The types the administrator manages (`GET /templates/contract-types`), no longer four fixed.
  const TYPES = contractTypes.types.map((row) => row.code);
  const { t } = useTranslation("contracts");
  const { t: tp } = useTranslation("platform");
  const { t: td } = useTranslation("domain");
  const { t: tc } = useTranslation("common");
  const { message } = App.useApp();
  const errorText = useErrorText();
  const queryClient = useQueryClient();
  const canCreate = usePermission("contract-templates:create");
  const canEdit = usePermission("contract-templates:update");
  const canDelete = usePermission("contract-templates:delete");
  const confirmDelete = useConfirmDelete();
  const canImport = usePermission("contract-templates:import");
  const canExport = usePermission("contract-templates:export");
  const [search, setSearch] = useState("");
  // The filter builder's values, applied to the rows read (CodeCash ResourcePage filters).
  const [filterValues, setFilterValues] = useState<Record<string, unknown>>({});
  // undefined: closed; null: a new template; a template: editing it.
  const [editor, setEditor] = useState<ContractTemplate | null>();
  // A new template that starts as a copy of a shared one (a company's own version).
  const [copyOf, setCopyOf] = useState<ContractTemplate>();
  const ownership = useOwnership();
  // The template opened read-only (CodeCash ResourcePage `viewing`, its DetailModal).
  const [viewing, setViewing] = useState<ContractTemplate>();
  const [history, setHistory] = useState<HistoryTarget>();
  const key = ["contract-templates", "admin", canEdit];
  /** Edited by the caller: the platform the shared templates, a company its own. */
  const editable = (row: ContractTemplate) => canEdit && ownership.mine(row);
  const templates = useQuery({
    queryKey: key,
    queryFn: () => listTemplatesForAdmin(canEdit),
  });
  const save = useMutation({
    mutationFn: (values: FormValues) =>
      editor
        ? updateTemplate(editor.id, editor.version, values)
        : createTemplate(values),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["contract-templates"] });
      void message.success(t("templates.saved"));
      setEditor(undefined);
      setCopyOf(undefined);
    },
  });

  /** Retires a template or brings it back (`PATCH /templates/{id}` with `active`). */
  const toggle = useMutation({
    mutationFn: (row: ContractTemplate) =>
      setTemplateActive(row.id, row.version, !row.active),
    onSuccess: (_, row) => {
      void queryClient.invalidateQueries({ queryKey: ["contract-templates"] });
      void message.success(
        t(row.active ? "templates.retiredDone" : "templates.activeDone"),
      );
    },
    onError: (error) => void message.error(errorText(problemOf(error).code)),
  });

  // A company hides a shared template from its drafters (others keep it), or shows it again.
  const hide = useMutation({
    mutationFn: (row: ContractTemplate) =>
      setTemplateHidden(row.id, !row.hidden),
    onSuccess: (_, row) => {
      void queryClient.invalidateQueries({ queryKey: ["contract-templates"] });
      void message.success(
        t(row.hidden ? "templates.shownDone" : "templates.hiddenDone"),
      );
    },
    onError: (error) => void message.error(errorText(problemOf(error).code)),
  });
  // Only a company hides: the platform's staff retire the shared templates instead.
  const canHide = canEdit && !ownership.platform;

  const rows = useMemo(() => {
    const words = search.trim().toLowerCase();
    const matches = (value: unknown, field: unknown) => {
      if (value === undefined || value === null || value === "") return true;
      const accepted = Array.isArray(value) ? value : [value];
      return !accepted.length || accepted.map(String).includes(String(field));
    };
    return (templates.data?.contractTemplates ?? []).filter(
      (row) =>
        (!words ||
          [row.id, row.name, row.description]
            .join(" ")
            .toLowerCase()
            .includes(words)) &&
        matches(filterValues.contractType, row.contractType) &&
        matches(filterValues.approvalPolicy, row.approvalPolicy) &&
        matches(filterValues.active, row.active),
    );
  }, [search, filterValues, templates.data]);

  const filterConfig: FilterConfig[] = [
    {
      key: "contractType",
      label: tp("fields.contractType"),
      type: "select",
      operators: ["eq"],
      options: TYPES.map((value) => ({
        value,
        label: td(`contractType.${value}`),
      })),
    },
    {
      key: "approvalPolicy",
      label: tp("fields.approvalPolicy"),
      type: "select",
      operators: ["eq"],
      options: POLICIES.map((value) => ({
        value,
        label: td(`policy.${value}`),
      })),
    },
    {
      key: "active",
      label: tp("fields.active"),
      type: "select",
      operators: ["eq"],
      options: [
        { value: "true", label: t("templates.active") },
        { value: "false", label: t("templates.retired") },
      ],
    },
  ];

  const columns = [
    {
      key: "code",
      width: 160,
      dataIndex: "id",
      title: tp("fields.code"),
      sorter: (a: ContractTemplate, b: ContractTemplate) =>
        a.id.localeCompare(b.id),
      render: (id: string) => (
        <Typography.Text style={{ whiteSpace: "nowrap" }}>{id}</Typography.Text>
      ),
    },
    {
      key: "name",
      dataIndex: "name",
      title: tp("fields.name"),
      sorter: (a: ContractTemplate, b: ContractTemplate) =>
        a.name.localeCompare(b.name),
      render: (name: string, row: ContractTemplate) => (
        <>
          {name}
          {ownership.tag(row)}
          {row.hidden ? (
            <span
              style={{ marginLeft: 8 }}
              data-testid={`hidden-tag-${row.id}`}
            >
              <ToneTag tone="warning">{t("templates.hiddenTag")}</ToneTag>
            </span>
          ) : null}
        </>
      ),
    },
    {
      key: "description",
      width: 220,
      dataIndex: "description",
      title: tp("fields.description"),
      render: (value?: string) => value || "—",
    },
    {
      key: "contractType",
      width: 170,
      dataIndex: "contractType",
      title: tp("fields.contractType"),
      sorter: (a: ContractTemplate, b: ContractTemplate) =>
        a.contractType.localeCompare(b.contractType),
      filters: TYPES.map((value) => ({
        text: td(`contractType.${value}`),
        value,
      })),
      onFilter: (value: unknown, row: ContractTemplate) =>
        row.contractType === value,
      render: (type: ContractType) => (
        <Tag bordered={false}>{td(`contractType.${type}`)}</Tag>
      ),
    },
    {
      key: "approvalPolicy",
      width: 190,
      dataIndex: "approvalPolicy",
      title: tp("fields.approvalPolicy"),
      sorter: (a: ContractTemplate, b: ContractTemplate) =>
        a.approvalPolicy.localeCompare(b.approvalPolicy),
      filters: POLICIES.map((value) => ({
        text: td(`policy.${value}`),
        value,
      })),
      onFilter: (value: unknown, row: ContractTemplate) =>
        row.approvalPolicy === value,
      render: (policy: ApprovalPolicy) => (
        <Tag bordered={false}>{td(`policy.${policy}`)}</Tag>
      ),
    },
    {
      key: "valueVnd",
      width: 170,
      dataIndex: "valueVnd",
      title: t("templates.fields.valueVnd"),
      align: "right" as const,
      render: (value: string) => <Money value={value} context="full" />,
    },
    {
      key: "penalty",
      width: 210,
      title: t("templates.fields.penalty"),
      render: (_: unknown, row: ContractTemplate) =>
        t("templates.penaltyValue", {
          grace: row.graceDays,
          rate: row.penaltyRatePct,
          cap: row.maxPenaltyPct,
        }),
    },
    {
      key: "signerRoles",
      width: 230,
      dataIndex: "signerRoles",
      title: tp("fields.signerRoles"),
      render: (roles?: string) =>
        (roles ? roles.split(";") : [])
          .map((role, index) => `${index + 1}. ${tc(`roles.${role}.name`)}`)
          .join(" → "),
    },
    {
      key: "ruleSet",
      width: 190,
      title: t("templates.fields.ruleSet"),
      render: (_: unknown, row: ContractTemplate) =>
        row.ruleSetId ? (
          <Tooltip title={row.ruleSetId}>
            {td(`ruleSet.${row.ruleSetId}`, { defaultValue: row.ruleSetId })}
            {row.ruleSetVersion ? ` · ${row.ruleSetVersion}` : ""}
          </Tooltip>
        ) : (
          "—"
        ),
    },
    {
      key: "active",
      width: 130,
      dataIndex: "active",
      title: tp("fields.active"),
      render: (active: boolean) => (
        <ToneTag tone={active ? "success" : "neutral"}>
          {t(active ? "templates.active" : "templates.retired")}
        </ToneTag>
      ),
    },
  ];

  // Stable per opened template: FormModal refills the form whenever this object changes.
  const initialValues = useMemo<Partial<FormValues>>(
    () =>
      editor
        ? {
            code: editor.id,
            name: editor.name,
            description: editor.description ?? "",
            contractType: editor.contractType,
            approvalPolicy: editor.approvalPolicy,
            valueVnd: editor.valueVnd,
            graceDays: editor.graceDays,
            penaltyRatePct: editor.penaltyRatePct,
            maxPenaltyPct: editor.maxPenaltyPct,
            signerRoles: editor.signerRoles,
            ruleSetId: editor.ruleSetId,
            workflowId: editor.workflowId ?? undefined,
            documentBody: editor.documentBody ?? "",
            active: editor.active,
          }
        : copyOf
          ? {
              name: t("ownership.copyName", { name: copyOf.name }),
              description: copyOf.description ?? "",
              contractType: copyOf.contractType,
              approvalPolicy: copyOf.approvalPolicy,
              valueVnd: copyOf.valueVnd,
              graceDays: copyOf.graceDays,
              penaltyRatePct: copyOf.penaltyRatePct,
              maxPenaltyPct: copyOf.maxPenaltyPct,
              signerRoles: copyOf.signerRoles,
              ruleSetId: copyOf.ruleSetId,
              workflowId: copyOf.workflowId ?? undefined,
              documentBody: copyOf.documentBody ?? "",
              active: true,
            }
          : {
              contractType: "GOODS_SUPPLY",
              approvalPolicy: "SINGLE_BUYER_APPROVAL",
              valueVnd: "1000000000",
              graceDays: 5,
              penaltyRatePct: "0.10",
              maxPenaltyPct: "8.00",
              signerRoles: "CONTRACT_OWNER;SUPPLIER",
              active: true,
            },
    [editor, copyOf, t],
  );
  const problem = save.isError ? problemOf(save.error) : null;
  const required = { required: true, message: t("errors.REQUIRED") };

  return (
    <AppPage
      active="platform"
      breadcrumb={[
        { label: tp("title"), to: "/platform/organizations" },
        { label: tp("resources.contract-templates") },
      ]}
    >
      <PageContainer>
        <Alert
          type="info"
          showIcon
          title={t("templates.bundle")}
          style={{ marginBottom: 16 }}
          data-testid="templates-bundle"
        />
        {templates.isError ? (
          <PageState kind="error" onRetry={() => void templates.refetch()} />
        ) : (
          <DataTable<ContractTemplate>
            hideCard
            mobileCards
            rowKey="id"
            loading={templates.isPending}
            columns={columns}
            dataSource={rows}
            scroll={{ x: 1900 }}
            searchValue={search}
            onSearch={setSearch}
            searchPlaceholder={t("templates.search")}
            onRefresh={() => void templates.refetch()}
            onAdd={
              canCreate
                ? () => {
                    setCopyOf(undefined);
                    setEditor(null);
                  }
                : undefined
            }
            showActions
            actionsWidth={104}
            // As on CodeCash's ResourcePage: one primary icon (edit for an administrator, detail
            // for a reader), the rest in the menu, detail first.
            customActions={(row: ContractTemplate) => (
              <TableRowActions
                primary={{
                  label: editable(row) ? tp("edit") : tp("detail"),
                  icon: editable(row) ? <EditOutlined /> : <EyeOutlined />,
                  tone: editable(row) ? "primary" : "neutral",
                  onClick: () =>
                    editable(row) ? setEditor(row) : setViewing(row),
                }}
                menu={[
                  {
                    key: "detail",
                    icon: <EyeOutlined />,
                    label: tp("detail"),
                    onClick: () => setViewing(row),
                  },
                  // A shared template stays the platform's: a company copies it, then edits.
                  ...(canCreate && !ownership.mine(row)
                    ? [
                        {
                          key: "copy",
                          icon: <CopyOutlined />,
                          label: t("ownership.copy"),
                          onClick: () => {
                            setCopyOf(row);
                            setEditor(null);
                          },
                        },
                      ]
                    : []),
                  ...(canHide && !ownership.mine(row)
                    ? [
                        {
                          key: "hide",
                          icon: row.hidden ? (
                            <EyeOutlined />
                          ) : (
                            <EyeInvisibleOutlined />
                          ),
                          label: t(
                            row.hidden ? "templates.show" : "templates.hide",
                          ),
                          disabled: hide.isPending,
                          onClick: () => hide.mutate(row),
                        },
                      ]
                    : []),
                  ...(editable(row)
                    ? [
                        {
                          key: "history",
                          icon: <HistoryOutlined />,
                          label: t("history.open"),
                          onClick: () =>
                            setHistory({
                              kind: "templates",
                              id: row.id,
                              name: row.name,
                            }),
                        },
                        {
                          key: "toggle",
                          label: t(
                            row.active
                              ? "templates.retire"
                              : "templates.restore",
                          ),
                          disabled: toggle.isPending,
                          onClick: () => toggle.mutate(row),
                        },
                        // Only a template made here can go; the service checks no draft used it.
                        ...(canDelete && row.origin === "APP"
                          ? [
                              {
                                key: "delete",
                                danger: true,
                                icon: <DeleteOutlined />,
                                label: t("remove.ok"),
                                onClick: () =>
                                  confirmDelete(
                                    "templates",
                                    row.id,
                                    row.name,
                                    () =>
                                      void queryClient.invalidateQueries({
                                        queryKey: ["contract-templates"],
                                      }),
                                  ),
                              },
                            ]
                          : []),
                      ]
                    : []),
                ]}
                moreLabel={tp("moreActions")}
              />
            )}
            columnSettings={{ storageKey: "contract-templates" }}
            filters={filterConfig}
            filterValues={filterValues}
            onFilterChange={(key, value) =>
              setFilterValues((current) => ({ ...current, [key]: value }))
            }
            onClearFilters={() => setFilterValues({})}
            pagination={{ pageSize: 20 }}
            exportable={canExport}
            exportFilename="contract-templates"
            // The contract service takes no bulk import of templates yet: the button stays, as on
            // CodeCash, and says so instead of reading the file.
            importable={canImport}
            onImport={
              canImport
                ? () => void message.info(t("templates.importUnavailable"))
                : undefined
            }
          />
        )}
      </PageContainer>
      <FormModal<FormValues>
        open={editor !== undefined}
        width={860}
        title={t(
          editor
            ? "templates.edit"
            : copyOf
              ? "ownership.copyTemplateTitle"
              : "templates.create",
        )}
        initialValues={initialValues}
        loading={save.isPending}
        onClose={() => {
          setEditor(undefined);
          setCopyOf(undefined);
          save.reset();
        }}
        // A refusal keeps the dialog open (FormModal closes only when this resolves).
        onSubmit={async (values) => {
          await save.mutateAsync(values);
        }}
      >
        {(form) => (
          <div data-testid="template-form">
            {problem ? (
              <Typography.Paragraph type="danger" data-testid="template-error">
                {errorText(problem.code)}
              </Typography.Paragraph>
            ) : null}
            <Row gutter={24}>
              <Col xs={24} md={12}>
                <Form.Item
                  name="code"
                  label={tp("fields.code")}
                  rules={[
                    required,
                    {
                      pattern: /^[A-Za-z0-9_-]{1,60}$/,
                      message: t("templates.codeHint"),
                    },
                  ]}
                  extra={
                    editor ? t("templates.codeFixed") : t("templates.codeHint")
                  }
                >
                  <Input disabled={!!editor} data-testid="template-code" />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item
                  name="name"
                  label={tp("fields.name")}
                  rules={[required]}
                >
                  <Input maxLength={250} data-testid="template-name" />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item
                  name="contractType"
                  label={tp("fields.contractType")}
                  rules={[required]}
                >
                  <Select
                    options={TYPES.map((value) => ({
                      value,
                      label: td(`contractType.${value}`),
                    }))}
                    onChange={(type: ContractType) => {
                      form.setFieldValue(
                        "ruleSetId",
                        contractTypes.types.find((row) => row.code === type)
                          ?.ruleSetId,
                      );
                      // Milestone templates belong to a type.
                      form.setFieldValue("workflowId", undefined);
                    }}
                  />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item
                  name="approvalPolicy"
                  label={tp("fields.approvalPolicy")}
                  rules={[required]}
                >
                  <Select
                    options={POLICIES.map((value) => ({
                      value,
                      label: td(`policy.${value}`),
                    }))}
                  />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item
                  name="valueVnd"
                  label={t("templates.fields.valueVnd")}
                  rules={[required]}
                >
                  <MoneyInput
                    aria-label={t("templates.fields.valueVnd")}
                    data-testid="template-value"
                  />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item
                  name="graceDays"
                  label={tp("fields.graceDays")}
                  rules={[required]}
                >
                  <InputNumber
                    min={0}
                    max={60}
                    suffix={t("draft.terms.unitDays")}
                    style={{ width: "100%" }}
                  />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item
                  name="penaltyRatePct"
                  label={tp("fields.penaltyRatePct")}
                  rules={[required]}
                >
                  <Input inputMode="decimal" />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item
                  name="maxPenaltyPct"
                  label={tp("fields.maxPenaltyPct")}
                  rules={[required]}
                  extra={t("templates.capHint")}
                >
                  <Input inputMode="decimal" data-testid="template-cap" />
                </Form.Item>
              </Col>
              <Col span={24}>
                <Form.Item
                  name="signerRoles"
                  label={tp("fields.signerRoles")}
                  rules={[required]}
                  extra={t("templates.signerHint")}
                >
                  <SigningRolePicker />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item
                  name="ruleSetId"
                  label={t("templates.fields.ruleSet")}
                  tooltip={t("templates.ruleSetTip")}
                >
                  <RuleSetSelect
                    templates={templates.data?.contractTemplates ?? []}
                    pinnedVersion={editor?.ruleSetVersion}
                  />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item
                  name="workflowId"
                  label={t("templates.fields.workflow")}
                  tooltip={t("templates.workflowTip")}
                >
                  <WorkflowSelect workflows={templates.data?.workflows ?? []} />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item
                  name="active"
                  label={tp("fields.active")}
                  valuePropName="checked"
                >
                  <Switch />
                </Form.Item>
              </Col>
              <Col span={24}>
                <Form.Item name="description" label={tp("fields.description")}>
                  <Input.TextArea
                    autoSize={{ minRows: 2, maxRows: 4 }}
                    maxLength={2000}
                  />
                </Form.Item>
              </Col>
              <Col span={24}>
                <Form.Item
                  name="documentBody"
                  label={tp("fields.documentBody")}
                >
                  <Input.TextArea
                    autoSize={{ minRows: 6, maxRows: 14 }}
                    maxLength={20000}
                  />
                </Form.Item>
              </Col>
            </Row>
          </div>
        )}
      </FormModal>
      <DetailModal
        open={!!viewing}
        entityName={tp("resources.contract-templates")}
        record={viewing}
        onClose={() => setViewing(undefined)}
        onEdit={
          viewing && editable(viewing)
            ? (record: ContractTemplate) => {
                setViewing(undefined);
                setEditor(record);
              }
            : undefined
        }
        items={
          viewing
            ? [
                { key: "code", label: tp("fields.code"), value: viewing.id },
                { key: "name", label: tp("fields.name"), value: viewing.name },
                {
                  key: "description",
                  label: tp("fields.description"),
                  span: 2,
                  value: viewing.description || "—",
                },
                // The whole bundle in one place: the schedule a draft starts from, in full.
                {
                  key: "workflow",
                  label: t("templates.fields.workflow"),
                  span: 2,
                  value: (
                    <TemplateSchedule
                      workflow={scheduleFor(viewing)}
                      fromType={!viewing.workflowId}
                    />
                  ),
                },
                {
                  key: "contractType",
                  label: tp("fields.contractType"),
                  value: td(`contractType.${viewing.contractType}`),
                },
                {
                  key: "approvalPolicy",
                  label: tp("fields.approvalPolicy"),
                  value: td(`policy.${viewing.approvalPolicy}`),
                },
                {
                  key: "valueVnd",
                  label: t("templates.fields.valueVnd"),
                  value: <Money value={viewing.valueVnd} context="full" />,
                },
                {
                  key: "penalty",
                  label: t("templates.fields.penalty"),
                  value: t("templates.penaltyValue", {
                    grace: viewing.graceDays,
                    rate: viewing.penaltyRatePct,
                    cap: viewing.maxPenaltyPct,
                  }),
                },
                {
                  key: "signerRoles",
                  label: tp("fields.signerRoles"),
                  span: 2,
                  value:
                    (viewing.signerRoles ? viewing.signerRoles.split(";") : [])
                      .map(
                        (role, index) =>
                          `${index + 1}. ${tc(`roles.${role}.name`)}`,
                      )
                      .join(" → ") || "—",
                },
                {
                  key: "ruleSet",
                  label: t("templates.fields.ruleSet"),
                  value: viewing.ruleSetId
                    ? `${td(`ruleSet.${viewing.ruleSetId}`, {
                        defaultValue: viewing.ruleSetId,
                      })}${viewing.ruleSetVersion ? ` · ${viewing.ruleSetVersion}` : ""}`
                    : "—",
                },

                {
                  key: "documentBody",
                  label: tp("fields.documentBody"),
                  span: 2,
                  value: (
                    <Typography.Paragraph
                      style={{ whiteSpace: "pre-wrap", margin: 0 }}
                      ellipsis={{ rows: 6, expandable: true }}
                    >
                      {viewing.documentBody || "—"}
                    </Typography.Paragraph>
                  ),
                },
                {
                  key: "active",
                  label: tp("fields.active"),
                  value: (
                    <ToneTag tone={viewing.active ? "success" : "neutral"}>
                      {t(
                        viewing.active
                          ? "templates.active"
                          : "templates.retired",
                      )}
                    </ToneTag>
                  ),
                },
                // Record bookkeeping, kept apart from the business fields.
                {
                  key: "system",
                  label: tp("systemInfo"),
                  span: 2,
                  value: (
                    <TechnicalDetails
                      items={[
                        { key: "id", label: "ID", value: viewing.id },
                        {
                          key: "origin",
                          label: tp("fields.origin"),
                          value: viewing.origin ? (
                            <OriginTag origin={viewing.origin} />
                          ) : null,
                        },
                        {
                          key: "version",
                          label: tp("fields.version"),
                          value: String(viewing.version),
                        },
                        {
                          key: "updatedAt",
                          label: tp("fields.updatedAt"),
                          value: viewing.updatedAt
                            ? formatDateTime(viewing.updatedAt)
                            : null,
                        },
                      ]}
                    />
                  ),
                },
              ]
            : []
        }
      />
      <HistoryDrawer target={history} onClose={() => setHistory(undefined)} />
    </AppPage>
  );
}

/**
 * The rule sets a template of this type may follow: the type's standard one and those of the
 * templates of the same type (the service accepts no other, 422 INVALID_OPTION).
 */
function RuleSetSelect({
  templates,
  pinnedVersion,
  value,
  onChange,
}: {
  templates: ContractTemplate[];
  /** The version the service pinned on the template being edited, if any. */
  pinnedVersion?: string;
  value?: string;
  onChange?: (value: string) => void;
}) {
  const { t } = useTranslation("contracts");
  const { t: td } = useTranslation("domain");
  // Follows the type picked in the same form.
  const type = Form.useWatch<ContractType | undefined>("contractType");
  const { types } = useContractTypes();
  const ids = type
    ? ruleSetChoices(
        type,
        templates,
        types.find((row) => row.code === type)?.ruleSetId,
      )
    : [];
  const label = (id: string) =>
    `${td(`ruleSet.${id}`, { defaultValue: id })} · ${id}`;
  // One rule set for the type (the usual case): nothing to choose, so it is shown, not asked.
  if (ids.length <= 1) {
    const id = value ?? ids[0];
    return (
      <div data-testid="template-rule-set">
        {/* The readable name; the code a technical reader may want sits in the tooltip. */}
        <Tooltip title={id}>
          <Typography.Text strong>
            {id ? td(`ruleSet.${id}`, { defaultValue: id }) : "—"}
          </Typography.Text>
        </Tooltip>
        {pinnedVersion && id === value ? (
          <Tag bordered={false} color="blue" style={{ marginInlineStart: 8 }}>
            {t("digitize.ruleSet.version", { version: pinnedVersion })}
          </Tag>
        ) : null}
        <div>
          <Typography.Text type="secondary" style={{ fontSize: 13 }}>
            {t("templates.ruleSetByType")}
          </Typography.Text>
        </div>
      </div>
    );
  }
  return (
    <>
      <Select
        value={value}
        onChange={onChange}
        allowClear
        placeholder={t("templates.ruleSetDefault")}
        aria-label={t("templates.fields.ruleSet")}
        options={ids.map((id) => ({ value: id, label: label(id) }))}
        data-testid="template-rule-set"
      />
      <Typography.Text type="secondary" style={{ fontSize: 13 }}>
        {t("templates.ruleSetHint")}
      </Typography.Text>
    </>
  );
}

/** "Ký hợp đồng 20% → Giao hàng 40% → …": a schedule by its milestone types' names. */
function scheduleOf(
  workflow: Workflow,
  td: (key: string, options: { defaultValue: string }) => string,
) {
  return workflow.stages
    .map(
      (stage) =>
        `${td(`milestoneType.${stage.type}`, { defaultValue: stage.name })} ${Number(stage.paymentPercent)}%`,
    )
    .join(" → ");
}

/**
 * The milestone template a draft of this template starts from: an active one of the type picked
 * in the same form (the service accepts no other, 422 INVALID_OPTION); empty, the type's default.
 */
function WorkflowSelect({
  workflows,
  value,
  onChange,
}: {
  workflows: Workflow[];
  value?: string;
  onChange?: (value?: string) => void;
}) {
  const { t } = useTranslation("contracts");
  const { t: td } = useTranslation("domain");
  const type = Form.useWatch<ContractType | undefined>("contractType");
  const options = workflows
    .filter(
      (row) =>
        row.contractType === type && (row.active !== false || row.id === value),
    )
    .map((row) => ({
      value: row.id,
      label: row.name,
      schedule: scheduleOf(row, td),
    }));
  return (
    <>
      <Select
        value={value}
        onChange={onChange}
        allowClear
        placeholder={t("templates.workflowDefault")}
        aria-label={t("templates.fields.workflow")}
        options={options}
        // Wide enough for the whole schedule.
        popupMatchSelectWidth={480}
        optionRender={(option) => (
          <div>
            <div>{option.data.label}</div>
            <Typography.Text
              type="secondary"
              style={{ fontSize: 12, whiteSpace: "normal" }}
            >
              {option.data.schedule}
            </Typography.Text>
          </div>
        )}
        data-testid="template-workflow"
      />
      <Typography.Text type="secondary" style={{ fontSize: 13 }}>
        {t("templates.workflowHint")}
      </Typography.Text>
    </>
  );
}

// The company's settings are its administrators': drafters only read them while drafting.
export default withPermission(
  ContractTemplatesPage,
  "contract-templates:update",
);

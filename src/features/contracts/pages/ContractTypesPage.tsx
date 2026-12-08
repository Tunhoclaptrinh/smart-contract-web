import "../registerLocales";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  App,
  Button,
  Col,
  Collapse,
  Form,
  Input,
  Row,
  Select,
  Switch,
  Tag,
  Typography,
} from "antd";
import {
  EditOutlined,
  HistoryOutlined,
  NodeIndexOutlined,
} from "@ant-design/icons";
import { DataTable, FormModal, PageContainer } from "@scw/ui";
import { usePermission, withPermission } from "@/shared/auth/Can";
import { useOwnership } from "../hooks/useOwnership";
import { AppPage } from "@/shared/layout/AppPage";
import { PageState } from "@/shared/ui/PageState";
import { TableRowActions } from "@/shared/ui/TableRowActions";
import { ToneTag } from "@/shared/ui/ToneTag";
import {
  createContractType,
  listRuleSetOptions,
  listWorkflowsForAdmin,
  updateContractType,
  type ContractTypeInput,
} from "../api";
import { TypeWorkflowsDrawer } from "../components/TypeWorkflowsDrawer";
import { HistoryDrawer, type HistoryTarget } from "../components/HistoryDrawer";
import { useContractTypes } from "../hooks/useCatalog";
import { problemOf } from "../lib/draftForm";
import { useErrorText } from "../lib/errorText";
import type { ContractTypeRow, MilestoneDefault } from "../types";
import { catalogRules } from "../lib/catalog";

/**
 * Contract types (TV2, contract service `/templates/contract-types`): the kinds of contract a
 * company drafts, managed as data instead of four fixed in code. Each names the rule set of
 * decision (TV5) its milestones are scored by; inside a type the administrator ticks the
 * milestones of that rule set into milestone templates (`TypeWorkflowsDrawer`) and picks the one a
 * new draft starts from. A retired type is no longer offered to drafters.
 */
function ContractTypesPage() {
  const { t } = useTranslation("contracts");
  const { t: tp } = useTranslation("platform");
  const { message } = App.useApp();
  const errorText = useErrorText();
  const queryClient = useQueryClient();
  const canCreate = usePermission("contract-templates:create");
  const ownership = useOwnership();
  const canEdit = usePermission("contract-templates:update");
  const canCreateWorkflow = usePermission("milestone-templates:create");
  const canEditWorkflow = usePermission("milestone-templates:update");
  const { query: types } = useContractTypes(canEdit);
  const ruleSets = useQuery({
    queryKey: ["contract-rule-set-options"],
    queryFn: listRuleSetOptions,
  });
  const workflows = useQuery({
    queryKey: ["contract-workflows", "admin", canEdit],
    queryFn: () => listWorkflowsForAdmin(canEdit),
  });
  const [search, setSearch] = useState("");
  // undefined: closed; null: a new type; a row: editing it.
  const [editor, setEditor] = useState<ContractTypeRow | null>();
  // The type whose milestone templates are open; `fresh`: just created, add its first one.
  const [drawer, setDrawer] = useState<{ code: string; fresh: boolean }>();
  const [history, setHistory] = useState<HistoryTarget>();

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["contract-types"] });
    for (const key of [
      "contract-rule-set-options",
      "contract-workflows",
      "contract-templates",
    ])
      void queryClient.invalidateQueries({ queryKey: [key] });
  };
  const save = useMutation({
    mutationFn: (values: ContractTypeInput) =>
      editor
        ? updateContractType(editor.code, editor.version, {
            name: values.name,
            description: values.description ?? "",
            ...(editor.workflowCount === 0 && { ruleSetId: values.ruleSetId }),
            ...(values.defaultWorkflowId && {
              defaultWorkflowId: values.defaultWorkflowId,
            }),
            active: values.active,
          })
        : createContractType(values),
    onSuccess: (saved) => {
      refresh();
      void message.success(t("catalog.types.saved"));
      // A new type has no milestones yet: go straight on to ticking them.
      if (!editor) setDrawer({ code: saved.code, fresh: true });
      setEditor(undefined);
    },
  });
  const toggle = useMutation({
    mutationFn: (row: ContractTypeRow) =>
      updateContractType(row.code, row.version, { active: !row.active }),
    onSuccess: refresh,
    onError: (error) => void message.error(errorText(problemOf(error).code)),
  });

  const rows = useMemo(() => {
    const words = search.trim().toLowerCase();
    return (types.data?.contractTypes ?? []).filter(
      (row) =>
        !words ||
        [row.code, row.name, row.description, row.ruleSetId]
          .join(" ")
          .toLowerCase()
          .includes(words),
    );
  }, [search, types.data]);
  const workflowName = (id: string | null) =>
    (id && workflows.data?.find((w) => w.id === id)?.name) || id || "—";

  const columns = [
    {
      key: "code",
      width: 250,
      dataIndex: "code",
      title: tp("fields.code"),
      sorter: (a: ContractTypeRow, b: ContractTypeRow) =>
        a.code.localeCompare(b.code),
    },
    {
      key: "name",
      width: 240,
      dataIndex: "name",
      title: tp("fields.name"),
      sorter: (a: ContractTypeRow, b: ContractTypeRow) =>
        a.name.localeCompare(b.name),
      render: (name: string, row: ContractTypeRow) => (
        <>
          {name}
          {ownership.tag(row)}
        </>
      ),
    },
    {
      key: "ruleSet",
      width: 200,
      title: t("templates.fields.ruleSet"),
      render: (_: unknown, row: ContractTypeRow) => (
        <Tag bordered={false} color="blue">
          {row.ruleSetId} · {row.ruleSetVersion}
        </Tag>
      ),
    },
    {
      key: "defaultWorkflow",
      width: 280,
      title: t("catalog.types.defaultWorkflow"),
      render: (_: unknown, row: ContractTypeRow) =>
        row.defaultWorkflowId ? (
          workflowName(row.defaultWorkflowId)
        ) : (
          <Typography.Text type="warning">
            {t("catalog.types.noWorkflow")}
          </Typography.Text>
        ),
    },
    {
      key: "workflowCount",
      width: 130,
      align: "right" as const,
      dataIndex: "workflowCount",
      title: t("catalog.types.workflowCount"),
      render: (count: number, row: ContractTypeRow) => (
        <Button
          type="link"
          size="small"
          icon={<NodeIndexOutlined />}
          onClick={() => setDrawer({ code: row.code, fresh: false })}
          data-testid={`type-workflows-${row.code}`}
        >
          {t("catalog.types.workflowsOf", { count })}
        </Button>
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

  const initialValues = useMemo<Partial<ContractTypeInput>>(
    () =>
      editor
        ? {
            code: editor.code,
            name: editor.name,
            description: editor.description,
            ruleSetId: editor.ruleSetId,
            defaultWorkflowId: editor.defaultWorkflowId ?? undefined,
            active: editor.active,
          }
        : { active: true },
    [editor],
  );
  /** What the type's rule set scores, in contract order (types only, from an older service). */
  const milestonesOf = (code?: string): MilestoneDefault[] => {
    const ruleSetId = types.data?.contractTypes.find(
      (row) => row.code === code,
    )?.ruleSetId;
    const option = ruleSets.data?.ruleSets.find(
      (r) => r.ruleSetId === ruleSetId,
    );
    return (
      option?.milestones ??
      (option?.milestoneTypes ?? []).map((type) => ({
        type,
        name: type,
        eventTypes: [],
        latePenalty: true,
        offsetDays: 0,
      }))
    );
  };
  const problem = save.isError ? problemOf(save.error) : null;
  const required = { required: true, message: t("errors.REQUIRED") };
  const rules = catalogRules(t);
  const ownWorkflows = (workflows.data ?? []).filter(
    (w) => editor && w.contractType === editor.code && w.active,
  );

  return (
    <AppPage
      active="platform"
      breadcrumb={[
        { label: tp("title"), to: "/platform/organizations" },
        { label: t("catalog.types.title") },
      ]}
    >
      <PageContainer>
        {types.isError ? (
          <PageState kind="error" onRetry={() => void types.refetch()} />
        ) : (
          <>
            <Alert
              type="info"
              showIcon
              title={t("catalog.types.flow")}
              style={{ marginBottom: 12 }}
              data-testid="catalog-flow"
            />
            <DataTable<ContractTypeRow>
              hideCard
              mobileCards
              rowKey="code"
              loading={types.isPending}
              columns={columns}
              dataSource={rows}
              scroll={{ x: 1350 }}
              searchValue={search}
              onSearch={setSearch}
              searchPlaceholder={t("catalog.types.search")}
              onRefresh={() => void types.refetch()}
              onAdd={canCreate ? () => setEditor(null) : undefined}
              showActions={canEdit}
              actionsWidth={104}
              customActions={(row: ContractTypeRow) => (
                <TableRowActions
                  // A shared type stays the platform's: a company opens its milestone templates.
                  primary={
                    ownership.mine(row)
                      ? {
                          label: tp("edit"),
                          icon: <EditOutlined />,
                          tone: "primary",
                          onClick: () => setEditor(row),
                        }
                      : {
                          label: t("catalog.workflows.title"),
                          icon: <NodeIndexOutlined />,
                          tone: "neutral",
                          onClick: () =>
                            setDrawer({ code: row.code, fresh: false }),
                        }
                  }
                  menu={[
                    ...(ownership.mine(row)
                      ? [
                          {
                            key: "workflows",
                            label: t("catalog.workflows.title"),
                            onClick: () =>
                              setDrawer({ code: row.code, fresh: false }),
                          },
                        ]
                      : []),
                    {
                      key: "history",
                      icon: <HistoryOutlined />,
                      label: t("history.open"),
                      onClick: () =>
                        setHistory({
                          kind: "contract-types",
                          id: row.code,
                          name: row.name,
                        }),
                    },
                    ...(ownership.mine(row)
                      ? [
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
                        ]
                      : []),
                  ]}
                  moreLabel={tp("moreActions")}
                />
              )}
              columnSettings={{ storageKey: "contract-types" }}
              pagination={{ pageSize: 20 }}
            />
          </>
        )}
      </PageContainer>
      <TypeWorkflowsDrawer
        key={drawer ? `${drawer.code}-${drawer.fresh}` : "closed"}
        type={types.data?.contractTypes.find(
          (row) => row.code === drawer?.code,
        )}
        workflows={workflows.data ?? []}
        milestones={milestonesOf(drawer?.code)}
        canCreate={canCreateWorkflow}
        canEdit={canEditWorkflow}
        startWithNew={drawer?.fresh}
        onClose={() => setDrawer(undefined)}
        onChanged={refresh}
      />
      <FormModal<ContractTypeInput>
        // A fresh form per row and for "Thêm mới": the form keeps no values of the last one opened.
        key={editor ? editor.code : "new"}
        open={editor !== undefined}
        width={720}
        title={t(editor ? "catalog.types.edit" : "catalog.types.create")}
        initialValues={initialValues}
        loading={save.isPending}
        onClose={() => {
          setEditor(undefined);
          save.reset();
        }}
        onSubmit={async (values) => {
          await save.mutateAsync(values);
        }}
      >
        {() => (
          <div data-testid="contract-type-form">
            {problem ? (
              <Typography.Paragraph
                type="danger"
                data-testid="contract-type-error"
              >
                {errorText(problem.code)}
              </Typography.Paragraph>
            ) : null}
            <Row gutter={16}>
              <Col xs={24} md={10}>
                <Form.Item
                  name="code"
                  label={tp("fields.code")}
                  tooltip={t("catalog.types.codeHint")}
                  rules={[
                    required,
                    {
                      pattern: /^[A-Z][A-Z0-9_]{1,39}$/,
                      message: t("catalog.codeFormat"),
                    },
                  ]}
                  normalize={(value: string) => value?.toUpperCase()}
                >
                  <Input disabled={!!editor} placeholder="EQUIPMENT_LEASE" />
                </Form.Item>
              </Col>
              <Col xs={24} md={14}>
                <Form.Item
                  name="name"
                  label={tp("fields.name")}
                  rules={rules.name}
                >
                  <Input maxLength={120} />
                </Form.Item>
              </Col>
              <Col xs={24}>
                <Form.Item
                  name="description"
                  label={tp("fields.description")}
                  rules={rules.description}
                  extra={t("catalog.types.descriptionHint")}
                >
                  <Input.TextArea rows={2} maxLength={1000} />
                </Form.Item>
              </Col>
              {editor ? (
                <Col xs={24} md={12}>
                  <Form.Item
                    name="defaultWorkflowId"
                    label={t("catalog.types.defaultWorkflow")}
                  >
                    <Select
                      options={ownWorkflows.map((w) => ({
                        value: w.id,
                        label: w.name,
                      }))}
                      notFoundContent={t("catalog.types.noWorkflow")}
                    />
                  </Form.Item>
                </Col>
              ) : null}
              <Col xs={24}>
                <Form.Item
                  name="active"
                  label={tp("fields.active")}
                  valuePropName="checked"
                >
                  <Switch />
                </Form.Item>
              </Col>
            </Row>
            {/* The rule set is the payment side's (TV5) concern: kept out of the way, opened for a
                new type since it must be picked, and showing the current one when closed. */}
            <Collapse
              size="small"
              defaultActiveKey={editor ? [] : ["advanced"]}
              data-testid="contract-type-advanced"
              items={[
                {
                  key: "advanced",
                  forceRender: true,
                  label: (
                    <Form.Item noStyle shouldUpdate>
                      {({ getFieldValue }) => {
                        const id = getFieldValue("ruleSetId") as
                          string | undefined;
                        return t("catalog.types.advanced", {
                          ruleSet: id ?? t("catalog.types.advancedNone"),
                        });
                      }}
                    </Form.Item>
                  ),
                  children: (
                    <Form.Item
                      name="ruleSetId"
                      label={t("templates.fields.ruleSet")}
                      extra={t("catalog.types.ruleSetHint")}
                      rules={[required]}
                      style={{ marginBottom: 0 }}
                    >
                      <Select
                        disabled={!!editor && editor.workflowCount > 0}
                        loading={ruleSets.isPending}
                        options={(ruleSets.data?.ruleSets ?? []).map((r) => ({
                          value: r.ruleSetId,
                          label: `${r.ruleSetId} · ${r.ruleSetVersion}`,
                        }))}
                      />
                    </Form.Item>
                  ),
                },
              ]}
              style={{ marginBottom: 12 }}
            />
            {!editor ? (
              <Typography.Text type="secondary">
                {t("catalog.types.nextStep")}
              </Typography.Text>
            ) : null}
          </div>
        )}
      </FormModal>
      <HistoryDrawer target={history} onClose={() => setHistory(undefined)} />
    </AppPage>
  );
}

// The company's settings are its administrators': drafters only read them while drafting.
export default withPermission(ContractTypesPage, "contract-templates:update");

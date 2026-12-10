import "../registerLocales";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation } from "@tanstack/react-query";
import {
  Button,
  Checkbox,
  Col,
  Form,
  Input,
  InputNumber,
  Row,
  Select,
  Switch,
  Typography,
  type FormInstance,
} from "antd";
import { DeleteOutlined, PlusOutlined } from "@ant-design/icons";
import { EvidenceSelect } from "./EvidenceTypes";
import { MilestoneTypeForm } from "./MilestoneTypes";
import { FormModal } from "@scw/ui";
import { createWorkflow, updateWorkflow, type WorkflowInput } from "../api";
import { pickStages, stagesTotal, type DraftStage } from "../lib/catalog";
import { problemOf } from "../lib/draftForm";
import { useErrorText } from "../lib/errorText";
import {
  type ContractTypeRow,
  type MilestoneDefault,
  type Workflow,
} from "../types";
import styles from "./WorkflowEditor.module.css";

type FormValues = Omit<WorkflowInput, "stages" | "contractType"> & {
  stages: DraftStage[];
};

const NEW_STAGE: DraftStage = {
  type: "",
  name: "",
  paymentPercent: "",
  eventTypes: [],
  latePenalty: true,
  offsetDays: 0,
};

/** The first free code for the type's next template: WF_<TYPE>_<n>. */
const nextId = (type: ContractTypeRow, taken: string[]) => {
  let n = 1;
  while (taken.includes(`WF_${type.code}_${n}`)) n++;
  return `WF_${type.code}_${n}`;
};

/**
 * Adding or editing a milestone template of one contract type (`/templates/workflows`): the
 * administrator ticks the milestones the type's rule set scores (decision, TV5), each starting from
 * the rule set's suggested documents, penalty and due day, then sets the shares (100% in all).
 * The service checks it all again; drafts already cut keep their milestones.
 */
export function WorkflowEditor({
  type,
  editing,
  copyOf,
  milestones,
  takenIds,
  canAddType = false,
  onTypesChanged,
  onClose,
  onSaved,
}: {
  type: ContractTypeRow;
  /** undefined: closed; null: a new template; a row: editing it. */
  editing: Workflow | null | undefined;
  /** A new template that starts as a copy of this shared one (a company's own version). */
  copyOf?: Workflow;
  /** What the type's rule set scores, in contract order. */
  milestones: MilestoneDefault[];
  takenIds: string[];
  /** May add a milestone type to the rule set from the picker. */
  canAddType?: boolean;
  onTypesChanged?: () => void;
  onClose: () => void;
  onSaved: (saved: Workflow) => void;
}) {
  const { t } = useTranslation("contracts");
  const { t: tp } = useTranslation("platform");
  const errorText = useErrorText();
  const save = useMutation({
    mutationFn: (values: FormValues) => {
      const stages = values.stages.map((stage, index) => ({
        ...stage,
        sequence: index + 1,
      }));
      return editing
        ? updateWorkflow(editing.id, editing.version, {
            name: values.name,
            description: values.description ?? "",
            stages,
            active: values.active,
          })
        : createWorkflow({
            ...values,
            contractType: type.code,
            stages,
            ...(copyOf ? { copiedFrom: copyOf.id } : {}),
          });
    },
    onSuccess: (saved) => {
      onSaved(saved);
      save.reset();
    },
  });
  // Read once when the dialog opens: lists read again meanwhile must not reset what is typed.
  const [initialValues] = useState<Partial<FormValues>>(() =>
    editing
      ? {
          id: editing.id,
          name: editing.name,
          description: editing.description,
          stages: editing.stages.map(({ sequence: _s, ...stage }) => stage),
          active: editing.active,
        }
      : copyOf
        ? {
            id: nextId(type, takenIds),
            name: t("ownership.copyName", { name: copyOf.name }),
            description: copyOf.description,
            stages: copyOf.stages.map(({ sequence: _s, ...stage }) => stage),
            active: true,
          }
        : {
            id: nextId(type, takenIds),
            name: type.name,
            stages: [],
            active: true,
          },
  );
  const problem = save.isError ? problemOf(save.error) : null;
  const required = { required: true, message: t("errors.REQUIRED") };

  return (
    <FormModal<FormValues>
      open={editing !== undefined}
      width={1100}
      title={t(
        editing
          ? "catalog.workflows.edit"
          : copyOf
            ? "ownership.copyTitle"
            : "catalog.workflows.create",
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
      {(form) => (
        <div data-testid="workflow-form">
          {problem ? (
            <Typography.Paragraph type="danger" data-testid="workflow-error">
              {[problem.code, ...Object.values(problem.fields ?? {})]
                .filter((code, index, all) => all.indexOf(code) === index)
                .map((code) => errorText(code))
                .join(" · ")}
            </Typography.Paragraph>
          ) : null}
          <Row gutter={16}>
            <Col xs={24} md={8}>
              <Form.Item
                name="id"
                label={tp("fields.code")}
                rules={[
                  required,
                  {
                    pattern: /^[A-Z][A-Z0-9_]{1,59}$/,
                    message: t("catalog.codeFormat"),
                  },
                ]}
                normalize={(value: string) => value?.toUpperCase()}
              >
                <Input disabled={!!editing} />
              </Form.Item>
            </Col>
            <Col xs={24} md={16}>
              <Form.Item
                name="name"
                label={tp("fields.name")}
                rules={[required]}
              >
                <Input maxLength={250} />
              </Form.Item>
            </Col>
            <Col xs={24} md={18}>
              <Form.Item name="description" label={tp("fields.description")}>
                <Input maxLength={1000} />
              </Form.Item>
            </Col>
            <Col xs={24} md={6}>
              <Form.Item
                name="active"
                label={tp("fields.active")}
                valuePropName="checked"
              >
                <Switch />
              </Form.Item>
            </Col>
          </Row>
          <StagesSection
            form={form}
            milestones={milestones}
            ruleSet={type.ruleSetId}
            canAddType={canAddType}
            onTypesChanged={onTypesChanged}
          />
        </div>
      )}
    </FormModal>
  );
}

/** The catalogue's own name: the administrator may have renamed or added the type. */
const nameOf = (_type: string, name: string) => name;

/**
 * The boxes to tick and the stage rows, sharing the rule set's milestone types. A type the
 * administrator adds here (from the boxes, or from a row's type list) shows at once, before the
 * list is read again: from the boxes it is ticked, from a row it becomes that row's type.
 */
function StagesSection({
  form,
  milestones: offered,
  ruleSet,
  canAddType,
  onTypesChanged,
}: {
  form: FormInstance<FormValues>;
  milestones: MilestoneDefault[];
  ruleSet: string;
  canAddType: boolean;
  onTypesChanged?: () => void;
}) {
  const [added, setAdded] = useState<MilestoneDefault[]>([]);
  // undefined: closed; "pick": from the boxes; a number: for that stage row.
  const [adding, setAdding] = useState<"pick" | number>();
  const milestones = [
    ...offered,
    ...added.filter((item) => !offered.some((o) => o.type === item.type)),
  ];
  const stages = (): DraftStage[] => form.getFieldValue("stages") ?? [];
  const onSaved = (saved: MilestoneDefault) => {
    const list = [...milestones, saved];
    setAdded((items) => [...items, saved]);
    if (adding === "pick") {
      const ticked = list
        .map((item) => item.type)
        .filter((type) => stages().some((stage) => stage?.type === type));
      form.setFieldValue(
        "stages",
        pickStages(stages(), [...ticked, saved.type], list, nameOf),
      );
    } else if (typeof adding === "number") {
      const rows = [...stages()];
      rows[adding] = { ...rows[adding], ...fromDefault(saved) };
      form.setFieldValue("stages", rows);
    }
    setAdding(undefined);
    onTypesChanged?.();
  };
  return (
    <>
      <MilestonePicker
        form={form}
        milestones={milestones}
        ruleSet={ruleSet}
        onAdd={canAddType ? () => setAdding("pick") : undefined}
      />
      <StageEditor
        form={form}
        milestones={milestones}
        onAdd={canAddType ? (index) => setAdding(index) : undefined}
      />
      {adding !== undefined ? (
        <MilestoneTypeForm
          ruleSetId={ruleSet}
          editing={null}
          canAddEvidence
          onClose={() => setAdding(undefined)}
          onSaved={onSaved}
        />
      ) : null}
    </>
  );
}

/** What a stage of a milestone type starts with; its share stays as typed. */
const fromDefault = (item: MilestoneDefault) => ({
  type: item.type,
  name: item.name,
  eventTypes: [...item.eventTypes],
  latePenalty: item.latePenalty,
  offsetDays: item.offsetDays,
});

/**
 * The milestones the rule set scores, as boxes to tick: ticking adds the stage with its suggested
 * documents, unticking removes it; what was typed for a stage still ticked is kept.
 */
function MilestonePicker({
  form,
  milestones,
  ruleSet,
  onAdd,
}: {
  form: FormInstance<FormValues>;
  milestones: MilestoneDefault[];
  ruleSet: string;
  onAdd?: () => void;
}) {
  const { t } = useTranslation("contracts");
  const { t: td } = useTranslation("domain");
  const stages: DraftStage[] = Form.useWatch("stages", form) ?? [];
  const ticked = milestones
    .map((item) => item.type)
    .filter((type) => stages.some((stage) => stage?.type === type));
  const label = nameOf;
  const tick = (types: string[]) =>
    form.setFieldValue(
      "stages",
      pickStages(form.getFieldValue("stages") ?? [], types, milestones, label),
    );
  if (!milestones.length && !onAdd) return null;
  return (
    <div data-testid="milestone-picker">
      <Typography.Text strong>{t("catalog.workflows.pick")}</Typography.Text>
      {onAdd ? (
        <Button
          type="link"
          size="small"
          icon={<PlusOutlined />}
          onClick={onAdd}
          data-testid="milestone-type-add"
        >
          {t("catalog.milestoneTypes.create")}
        </Button>
      ) : null}
      <br />
      <Typography.Text type="secondary" className={styles.hint}>
        {t("catalog.workflows.pickHint", { ruleSet })}
      </Typography.Text>
      <Checkbox.Group
        value={ticked}
        onChange={(types) => tick(types.map(String))}
        style={{ display: "block" }}
      >
        <div className={styles.picker}>
          {milestones.map((item) => (
            <label
              key={item.type}
              className={`${styles.pick} ${ticked.includes(item.type) ? styles.picked : ""}`}
            >
              <Checkbox value={item.type}>
                {label(item.type, item.name)}
              </Checkbox>
              <span className={styles.pickDocs}>
                {item.eventTypes
                  .map((event) => td(`eventType.${event}`))
                  .join(", ")}
              </span>
            </label>
          ))}
        </div>
      </Checkbox.Group>
    </div>
  );
}

/**
 * The stages, one row each: milestone type, name, share, documents to submit, due day and late
 * penalty, with the running total the service requires to be 100%.
 */
function StageEditor({
  form,
  milestones,
  onAdd,
}: {
  form: FormInstance<FormValues>;
  milestones: MilestoneDefault[];
  /** Add a milestone type to the rule set for the stage row at `index`. */
  onAdd?: (index: number) => void;
}) {
  const { t } = useTranslation("contracts");
  const stages = Form.useWatch("stages", form) ?? [];
  const allowed = milestones.map((item) => item.type);
  const total = stagesTotal(stages);
  const required = { required: true, message: t("errors.REQUIRED") };
  return (
    <div className={styles.stages} data-testid="workflow-stages">
      <div className={styles.head}>
        <Typography.Text strong>
          {t("catalog.workflows.stages")}
        </Typography.Text>
        <Typography.Text
          type={total === "100.00" ? "success" : "danger"}
          data-testid="workflow-total"
        >
          {t("catalog.workflows.total", { total })}
        </Typography.Text>
      </div>
      <Form.List name="stages">
        {(fields, { add, remove }) => (
          <>
            {fields.length ? (
              <div className={`${styles.row} ${styles.labels}`}>
                <span>#</span>
                <span>{t("catalog.workflows.stageType")}</span>
                <span>{t("catalog.workflows.stageName")}</span>
                <span>{t("catalog.workflows.percent")}</span>
                <span>{t("catalog.workflows.events")}</span>
                <span>{t("catalog.workflows.offsetDays")}</span>
                <span>{t("catalog.workflows.latePenalty")}</span>
                <span />
              </div>
            ) : (
              <Typography.Text type="secondary">
                {t("catalog.workflows.noStages")}
              </Typography.Text>
            )}
            {fields.map((field, index) => (
              <div key={field.key} className={styles.row}>
                <span className={styles.order}>{index + 1}</span>
                <Form.Item
                  name={[field.name, "type"]}
                  rules={[required]}
                  noStyle
                >
                  {allowed.length ? (
                    <Select
                      aria-label={t("catalog.workflows.stageType")}
                      options={milestones.map((item) => ({
                        value: item.type,
                        label: item.name,
                      }))}
                      // A row left empty takes the type's name, documents and penalty.
                      onChange={(value: string) => {
                        const item = milestones.find((m) => m.type === value);
                        const row = form.getFieldValue(["stages", field.name]);
                        if (item && !row?.name)
                          form.setFieldValue(["stages", field.name], {
                            ...row,
                            ...fromDefault(item),
                          });
                      }}
                      popupRender={(menu) => (
                        <>
                          {menu}
                          {onAdd ? (
                            <Button
                              type="link"
                              icon={<PlusOutlined />}
                              block
                              style={{ justifyContent: "flex-start" }}
                              onClick={() => onAdd(field.name)}
                              data-testid={`stage-type-add-${index}`}
                            >
                              {t("catalog.milestoneTypes.create")}
                            </Button>
                          ) : null}
                        </>
                      )}
                    />
                  ) : (
                    <Input
                      aria-label={t("catalog.workflows.stageType")}
                      placeholder="DELIVERY"
                    />
                  )}
                </Form.Item>
                <Form.Item
                  name={[field.name, "name"]}
                  rules={[required]}
                  noStyle
                >
                  <Input aria-label={t("catalog.workflows.stageName")} />
                </Form.Item>
                <Form.Item
                  name={[field.name, "paymentPercent"]}
                  rules={[required]}
                  noStyle
                >
                  <Input
                    aria-label={t("catalog.workflows.percent")}
                    suffix="%"
                    inputMode="decimal"
                  />
                </Form.Item>
                <Form.Item
                  name={[field.name, "eventTypes"]}
                  rules={[required]}
                  noStyle
                >
                  <EvidenceSelect
                    aria-label={t("catalog.workflows.events")}
                    maxTagCount="responsive"
                    canAdd={!!onAdd}
                    testId={`stage-events-${index}`}
                  />
                </Form.Item>
                <Form.Item
                  name={[field.name, "offsetDays"]}
                  rules={[required]}
                  noStyle
                >
                  <InputNumber
                    aria-label={t("catalog.workflows.offsetDays")}
                    min={0}
                    max={3650}
                    style={{ width: "100%" }}
                  />
                </Form.Item>
                <Form.Item
                  name={[field.name, "latePenalty"]}
                  valuePropName="checked"
                  noStyle
                >
                  <Switch aria-label={t("catalog.workflows.latePenalty")} />
                </Form.Item>
                <Button
                  type="text"
                  danger
                  icon={<DeleteOutlined />}
                  aria-label={t("catalog.workflows.removeStage")}
                  onClick={() => remove(field.name)}
                />
              </div>
            ))}
            <Button
              type="dashed"
              icon={<PlusOutlined />}
              onClick={() => add({ ...NEW_STAGE })}
              disabled={fields.length >= 20}
              block
            >
              {t("catalog.workflows.addStage")}
            </Button>
          </>
        )}
      </Form.List>
    </div>
  );
}

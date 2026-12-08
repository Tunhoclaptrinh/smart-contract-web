import "../registerLocales";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  App,
  Button,
  Card,
  Form,
  Input,
  Select,
  Typography,
} from "antd";
import {
  CheckCircleOutlined,
  CloseCircleOutlined,
  ExclamationCircleOutlined,
} from "@ant-design/icons";
import { PageContainer } from "@scw/ui";
import { usePermission, withPermission } from "@/shared/auth/Can";
import { AppPage } from "@/shared/layout/AppPage";
import { PageState } from "@/shared/ui/PageState";
import {
  getTermStandards,
  resetTermStandards,
  setTermStandards,
  type TermStandards,
} from "../api";
import { CompanySettingBar } from "../components/CompanySettingBar";
import { useContractTypes } from "../hooks/useCatalog";
import { HistoryDrawer, type HistoryTarget } from "../components/HistoryDrawer";
import { problemOf } from "../lib/draftForm";
import { useErrorText } from "../lib/errorText";
import { positionText } from "../lib/standardText";
import {
  DEFAULT_TERM_STANDARDS,
  STANDARD_FIELDS,
  STANDARD_FIELD_NAMES,
  fallbackStricter,
  type StandardField,
  type TermStandard,
} from "../lib/standards";
import styles from "./TermStandardsPage.module.css";

const POSITION = /^\d{1,5}(?:\.\d{1,2})?$/;
/** "" is the general playbook, every other value a contract type's own. */
const GENERAL = "";

/** Every term on the page, in the playbook's order, with what the company stored for it. */
function rowsOf(saved: TermStandard[]): TermStandard[] {
  return STANDARD_FIELD_NAMES.map((field) => {
    const row =
      saved.find((item) => item.field === field) ??
      DEFAULT_TERM_STANDARDS.find((item) => item.field === field)!;
    return {
      field,
      standard: row.standard,
      fallback: row.fallback ?? "",
      note: row.note ?? "",
    };
  });
}

/**
 * The company's standard terms (TV2, contract service `/templates/term-standards`), as a contract
 * playbook (Ironclad Playbooks, Harvey): for each term the position the company wants and the one
 * it still accepts after a look. A draft that misses them is flagged to the buyer on the review
 * page and while drafting; nothing is refused (the legal cap stays the hard check). Each contract
 * type may keep its own (Ironclad keeps a playbook per contract type), else the general one
 * applies: the type picked at the top says which is edited. New in the
 * BTL: CodeCash had no playbook, so there is no old screen to port.
 */
function TermStandardsPage() {
  const { t, i18n } = useTranslation("contracts");
  const { t: tp } = useTranslation("platform");
  const { message } = App.useApp();
  const errorText = useErrorText();
  const queryClient = useQueryClient();
  const canEdit = usePermission("contract-templates:update");
  const [form] = Form.useForm<{ standards: TermStandard[] }>();
  const watched = Form.useWatch("standards", form);
  const [history, setHistory] = useState<HistoryTarget>();
  const [type, setType] = useState(GENERAL);
  const contractTypes = useContractTypes();
  const queryKey = ["term-standards", type];

  const standards = useQuery({
    queryKey,
    queryFn: () => getTermStandards(type || undefined),
  });
  // The types with their own playbook, as the last general read listed them.
  const general = queryClient.getQueryData<TermStandards>([
    "term-standards",
    GENERAL,
  ]);
  const customTypes = standards.data?.customTypes ?? general?.customTypes ?? [];
  useEffect(() => {
    if (standards.data)
      form.setFieldsValue({ standards: rowsOf(standards.data.standards) });
  }, [standards.data, form]);

  const stored = (saved: TermStandards) => {
    queryClient.setQueryData(queryKey, saved);
    // Drafts read the playbook of their type; the other reads list `customTypes` again.
    void queryClient.invalidateQueries({
      queryKey: ["term-standards"],
      predicate: (query) => query.queryKey[1] !== type,
    });
    void queryClient.invalidateQueries({ queryKey: ["catalog-history"] });
  };
  const failed = (error: unknown) => {
    const problem = problemOf(error);
    message.error(errorText(problem.issues[0]?.code ?? problem.code));
  };
  const save = useMutation({
    mutationFn: (rows: TermStandard[]) =>
      setTermStandards(
        rows.map((row) => ({
          field: row.field,
          standard: row.standard.trim(),
          fallback: row.fallback?.trim() ? row.fallback.trim() : null,
          ...(row.note?.trim() ? { note: row.note.trim() } : {}),
        })),
        standards.data!.version,
        type || undefined,
      ),
    onSuccess: (saved) => {
      stored(saved);
      message.success(t("termStandards.saved"));
    },
    onError: failed,
  });
  const reset = useMutation({
    mutationFn: () => resetTermStandards(type || undefined),
    onSuccess: (saved) => {
      stored(saved);
      message.success(
        t(type ? "companySetting.type.resetDone" : "companySetting.resetDone"),
      );
    },
    onError: failed,
  });

  const shown = (field: StandardField, value: string) =>
    positionText(t, i18n.language, field, value);
  /** The three zones of a term, as the buyer will see a draft's value fall in them. */
  const scale = (field: StandardField, typed?: Partial<TermStandard>) => {
    // Only a standard the administrator typed in full has zones to show.
    if (!typed?.standard || !POSITION.test(typed.standard)) return null;
    const row: TermStandard = { ...typed, field, standard: typed.standard };
    const op = STANDARD_FIELDS[row.field].op;
    const fallback =
      row.fallback && POSITION.test(row.fallback) && !fallbackStricter(row)
        ? row.fallback
        : null;
    const values = {
      standard: shown(row.field, row.standard),
      fallback: fallback ? shown(row.field, fallback) : "",
    };
    return (
      <div className={styles.scale} data-testid="term-scale">
        <span className={`${styles.zone} ${styles.ok}`}>
          <CheckCircleOutlined />
          {t(`termStandards.zone.${op}.ok`, values)}
        </span>
        {fallback && (
          <span className={`${styles.zone} ${styles.review}`}>
            <ExclamationCircleOutlined />
            {t(`termStandards.zone.${op}.review`, values)}
          </span>
        )}
        <span className={`${styles.zone} ${styles.unacceptable}`}>
          <CloseCircleOutlined />
          {t(
            `termStandards.zone.${op}.${fallback ? "unacceptable" : "unacceptableNoFallback"}`,
            values,
          )}
        </span>
      </div>
    );
  };

  const positionRules = (required: boolean) => [
    ...(required ? [{ required: true, message: t("errors.REQUIRED") }] : []),
    { pattern: POSITION, message: t("termStandards.format") },
  ];

  return (
    <AppPage
      active="platform"
      breadcrumb={[
        { label: tp("title"), to: "/platform/organizations" },
        { label: t("termStandards.title") },
      ]}
    >
      <PageContainer>
        {standards.isError ? (
          <PageState kind="error" onRetry={() => void standards.refetch()} />
        ) : (
          <>
            <Alert
              type="info"
              showIcon
              title={t("termStandards.intro")}
              style={{ marginBottom: 12 }}
            />
            <div className={styles.scope}>
              <Typography.Text strong>
                {t("termStandards.scope")}
              </Typography.Text>
              <Select
                value={type}
                onChange={setType}
                className={styles.scopeSelect}
                aria-label={t("termStandards.scope")}
                data-testid="standards-type"
                options={[
                  { value: GENERAL, label: t("termStandards.general") },
                  ...contractTypes.types.map((row) => ({
                    value: row.code,
                    label: customTypes.includes(row.code)
                      ? t("termStandards.typeOwn", {
                          name: contractTypes.nameOf(row.code),
                        })
                      : contractTypes.nameOf(row.code),
                  })),
                ]}
              />
              <Typography.Text type="secondary">
                {t(
                  type
                    ? "termStandards.scopeTypeHint"
                    : "termStandards.scopeHint",
                )}
              </Typography.Text>
            </div>
            <Card
              loading={standards.isPending}
              title={
                standards.data ? (
                  <CompanySettingBar
                    id={standards.data.id}
                    inherited={standards.data.inherited}
                    typeName={type ? contractTypes.nameOf(type) : undefined}
                    canEdit={canEdit}
                    resetting={reset.isPending}
                    onReset={() => reset.mutate()}
                    onHistory={() =>
                      setHistory({
                        kind: "term-standards",
                        id: standards.data.id,
                        name: type
                          ? `${t("termStandards.historyName")} · ${contractTypes.nameOf(type)}`
                          : t("termStandards.historyName"),
                      })
                    }
                  />
                ) : null
              }
            >
              <Form
                form={form}
                layout="vertical"
                disabled={!canEdit || save.isPending}
                // Read the whole list: the term of each row has no input, so `values` leaves it out.
                onFinish={() => save.mutate(form.getFieldValue("standards"))}
                data-testid="term-standards"
              >
                <Form.List name="standards">
                  {(fields) =>
                    fields.map((field, index) => {
                      const row = watched?.[index];
                      const name = STANDARD_FIELD_NAMES[index];
                      const kind = STANDARD_FIELDS[name].kind;
                      const op = STANDARD_FIELDS[name].op;
                      const suffix = t(
                        kind === "decimal"
                          ? "termStandards.suffix.percent"
                          : "termStandards.suffix.days",
                      );
                      return (
                        <div
                          key={field.key}
                          className={styles.term}
                          data-testid="term-standard"
                        >
                          <div>
                            <Typography.Text className={styles.name}>
                              {t(`termStandards.fields.${name}`)}
                            </Typography.Text>
                            <Typography.Text
                              type="secondary"
                              className={styles.direction}
                            >
                              {t(`termStandards.direction.${op}`)}
                            </Typography.Text>
                          </div>
                          <Form.Item
                            label={t("termStandards.standard")}
                            tooltip={t("termStandards.standardHint")}
                            name={[field.name, "standard"]}
                            rules={positionRules(true)}
                            className={styles.input}
                          >
                            <Input
                              suffix={suffix}
                              inputMode="decimal"
                              data-testid="term-standard-input"
                            />
                          </Form.Item>
                          <Form.Item
                            label={t("termStandards.fallback")}
                            tooltip={t("termStandards.fallbackHint")}
                            name={[field.name, "fallback"]}
                            dependencies={[
                              ["standards", field.name, "standard"],
                            ]}
                            rules={[
                              ...positionRules(false),
                              {
                                validator: async (_, fallback?: string) => {
                                  // Ant Design returns `any`; the row is this form's own.
                                  const current: TermStandard =
                                    form.getFieldValue([
                                      "standards",
                                      field.name,
                                    ]);
                                  if (
                                    fallback &&
                                    fallbackStricter({
                                      ...current,
                                      field: STANDARD_FIELD_NAMES[field.name],
                                      fallback,
                                    })
                                  )
                                    throw new Error(
                                      errorText("TERM_FALLBACK_STRICTER") ??
                                        undefined,
                                    );
                                },
                              },
                            ]}
                            className={styles.input}
                          >
                            <Input
                              suffix={suffix}
                              inputMode="decimal"
                              placeholder={t("termStandards.noFallback")}
                              data-testid="term-fallback-input"
                            />
                          </Form.Item>
                          {scale(name, row)}
                          <Form.Item
                            label={t("termStandards.note")}
                            tooltip={t("termStandards.noteHint")}
                            name={[field.name, "note"]}
                            className={`${styles.input} ${styles.note}`}
                          >
                            <Input.TextArea
                              autoSize={{ minRows: 1, maxRows: 3 }}
                              maxLength={300}
                              placeholder={t("termStandards.notePlaceholder")}
                              data-testid="term-note-input"
                            />
                          </Form.Item>
                        </div>
                      );
                    })
                  }
                </Form.List>
                {canEdit && (
                  <div className={styles.actions}>
                    <Button
                      type="primary"
                      htmlType="submit"
                      loading={save.isPending}
                      data-testid="standards-save"
                    >
                      {t("termStandards.save")}
                    </Button>
                  </div>
                )}
              </Form>
            </Card>
          </>
        )}
      </PageContainer>
      <HistoryDrawer target={history} onClose={() => setHistory(undefined)} />
    </AppPage>
  );
}

// The company's settings are its administrators': drafters only read them while drafting.
export default withPermission(TermStandardsPage, "contract-templates:update");

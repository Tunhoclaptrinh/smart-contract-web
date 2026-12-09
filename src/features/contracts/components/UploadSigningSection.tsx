import "../registerLocales";
import type { ReactNode } from "react";
import { Alert, Button, Divider, Form, Select, Tag, Typography } from "antd";
import { PlusOutlined } from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { SignerOrderActions } from "@/shared/ui/SignerOrderActions";
import { MAX_SIGNERS } from "../lib/members";
import type { Party, Signer } from "../types";
import { FieldError } from "./FieldError";
import { HelpLabel } from "./HelpLabel";
import styles from "./ContractUploadForm.module.css";

interface UploadSigningSectionProps {
  signers: Signer[];
  setSigners: (signers: Signer[]) => void;
  move: (index: number, by: -1 | 1) => void;
  /** The members who may take a turn: of its party, and of its role when the template fixes one. */
  peopleFor: (
    party: Party,
    role?: string,
  ) => { value: string; label: string }[];
  /** Shown in a turn's list when it has nobody to pick (the members are the only source). */
  emptyHint?: string;
  /** The template's signing order (`signerRoles`): one fixed turn per role; none on older drafts. */
  roles: string[];
  templateId?: string;
  templateName?: string;
  /** The problem of one turn (the service's, or a member who no longer fits it). */
  problemOf: (signer: Signer, index: number) => string | undefined;
  /** The service's problem with the whole list, if any. */
  listProblem?: ReactNode;
}

/**
 * The template's signing rule and the ordered signer list.
 *
 * BTL: the template is picked in step 1 and fixes the signing order, so this step names it (no
 * picker asking again); a template's turn keeps its party and names its role, and its
 * order is not moved, added to or removed (the service checks it, SIGNER_ORDER_MISMATCH). The
 * people come from the contract's members (`peopleFor`), as the BTL has no user directory.
 */
export function UploadSigningSection({
  signers,
  setSigners,
  move,
  peopleFor,
  emptyHint,
  roles,
  templateId,
  templateName,
  problemOf,
  listProblem,
}: UploadSigningSectionProps) {
  const { t } = useTranslation("contracts");
  const { t: tl } = useTranslation("contracts", { keyPrefix: "lite" });
  const { t: tc } = useTranslation("common");
  const { t: td } = useTranslation("domain");
  const fixed = roles.length > 0;
  return (
    <>
      <Divider className={styles.divider} titlePlacement="start">
        {t("contractUpload.sections.signing")}
      </Divider>
      {signers.length === 1 ? (
        <Alert
          type="warning"
          showIcon
          title={tl("singleSigner")}
          style={{ marginBottom: 16 }}
        />
      ) : null}
      {listProblem}
      <div data-testid="template-and-signers">
        {/* The template was picked in step 1: said here, not asked again. */}
        {templateId || templateName ? (
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 16 }}
            data-testid="contract-template-picker"
            title={
              fixed
                ? t("contractUpload.templates.signingByTemplate", {
                    name: templateName ?? templateId,
                    count: roles.length,
                  })
                : t("contractUpload.templates.byTemplate", {
                    name: templateName ?? templateId,
                  })
            }
          />
        ) : null}
        <Form.Item
          layout="vertical"
          label={
            <HelpLabel
              label={t("contractUpload.form.signers.label")}
              hint={
                fixed
                  ? t("draft.members.signersByTemplate")
                  : t("contractUpload.form.signers.hint")
              }
            />
          }
          required
        >
          <div data-testid="signer-list">
            {signers.map((signer, index) => (
              <div
                className={styles.signerRow}
                data-testid="signer-row"
                key={`${index}-${signer.party}`}
              >
                <Tag
                  className={styles.signerIndex}
                  color={index === signers.length - 1 ? "gold" : "blue"}
                >
                  {index + 1}
                </Tag>
                <div
                  className={styles.signerSide}
                  data-testid={fixed ? "signer-role" : undefined}
                >
                  {fixed ? (
                    // A template's turn keeps its party: its role and side, in full.
                    <div>
                      <Typography.Text strong>
                        {tc(`roles.${roles[index]}.name`)}
                      </Typography.Text>
                      <div>
                        <Typography.Text
                          type="secondary"
                          style={{ fontSize: 12 }}
                        >
                          {td(`side.${signer.party}`)}
                        </Typography.Text>
                      </div>
                    </div>
                  ) : (
                    <Select<Party>
                      aria-label={t("contractUpload.form.signers.sideAt", {
                        index: index + 1,
                      })}
                      value={signer.party}
                      style={{ width: "100%" }}
                      onChange={(party) =>
                        setSigners(
                          signers.map((s, i) =>
                            i === index
                              ? {
                                  party,
                                  userId: "",
                                }
                              : s,
                          ),
                        )
                      }
                      options={(["BUYER", "SUPPLIER"] as const).map(
                        (party) => ({
                          value: party,
                          label: td(`side.${party}`),
                        }),
                      )}
                    />
                  )}
                </div>
                <div className={styles.signerPerson}>
                  <FieldError code={problemOf(signer, index)}>
                    <Select
                      aria-label={t("contractUpload.form.signers.personAt", {
                        index: index + 1,
                      })}
                      value={signer.userId || undefined}
                      style={{ width: "100%" }}
                      placeholder={t("contractUpload.form.signers.person")}
                      onChange={(userId: string) =>
                        setSigners(
                          signers.map((s, i) =>
                            i === index ? { ...s, userId } : s,
                          ),
                        )
                      }
                      notFoundContent={emptyHint}
                      options={peopleFor(
                        signer.party,
                        fixed ? roles[index] : undefined,
                      )}
                    />
                  </FieldError>
                </div>
                {fixed ? (
                  <span />
                ) : (
                  <SignerOrderActions
                    className={styles.signerActions}
                    first={index === 0}
                    last={index === signers.length - 1}
                    onUp={() => move(index, -1)}
                    onDown={() => move(index, 1)}
                    onRemove={() =>
                      setSigners(signers.filter((_, i) => i !== index))
                    }
                  />
                )}
              </div>
            ))}
          </div>
          <div className={styles.signerFooter}>
            <Button
              data-testid="signer-add"
              size="small"
              icon={<PlusOutlined />}
              disabled={fixed || signers.length >= MAX_SIGNERS}
              onClick={() =>
                setSigners([
                  ...signers,
                  {
                    party: "BUYER",
                    userId: "",
                  },
                ])
              }
            >
              {t("contractUpload.form.signers.add")}
            </Button>{" "}
            {/* A template's turns are said in the note above. */}
            {fixed ? null : (
              <Typography.Text type="secondary" data-testid="signer-count">
                {t("contractUpload.form.signers.count", {
                  count: signers.length,
                  max: MAX_SIGNERS,
                })}
              </Typography.Text>
            )}
          </div>
        </Form.Item>
      </div>
    </>
  );
}

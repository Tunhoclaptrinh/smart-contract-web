import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  Alert,
  Button,
  Flex,
  Input,
  Select,
  Space,
  Table,
  Typography,
} from "antd";
import { DeleteOutlined, PlusOutlined } from "@ant-design/icons";
import { useCurrentUser } from "@/shared/auth/session";
import { DemoFillButton } from "@/shared/ui/DemoFillButton";
import { SignerOrderActions } from "@/shared/ui/SignerOrderActions";
import { useErrorText } from "../lib/errorText";
import {
  EVENT_SIDE,
  MAX_SIGNERS,
  MEMBER_ROLES,
  fitsTurn,
  canExecute,
  isOtherSideRole,
  missingApprovalRoles,
  isMemberSigner,
  move,
  signersForRoles,
  sodClash,
  suggestTeam,
  toMemberRows,
  type MemberRow,
} from "../lib/members";
import {
  EVENT_TYPES,
  type ApprovalPolicy,
  type Member,
  type Milestone,
  type Party,
  type Signer,
} from "../types";
import { FieldError } from "./FieldError";
import { StepSection } from "./StepSection";
import styles from "./MembersStep.module.css";

type Problems = Record<number, Record<string, string>>;

interface Props {
  milestones: Milestone[];
  members: Member[];
  signers: Signer[];
  /** The template's signing order ("SUPPLIER;CONTRACT_OWNER"); none on drafts made before it was kept. */
  signerRoles?: string;
  /** The template's name, shown with its turns. */
  templateName?: string;
  /** The approval policy: the roles that approve each milestone, which buyer members must hold. */
  approvalPolicy?: ApprovalPolicy;
  problems: { members: Problems; signers: Problems };
  busy: boolean;
  onSubmit: (rows: MemberRow[], signers: Signer[]) => void;
  /** More actions beside the save button (leaving the wizard). */
  footer?: ReactNode;
}

const PARTIES: Party[] = ["BUYER", "SUPPLIER"];
/** The supplier account of the demo data, proposed by the sample button. */
const DEMO_SUPPLIER_ID = "u-supplier";
const emptyMember = (): MemberRow => ({
  userId: "",
  party: "SUPPLIER",
  executes: [],
  approves: [],
  eventTypes: [],
});

/**
 * Step 3: who works on the contract and who signs it. A signer is picked from the members of their
 * party; one whose member was removed or moved is marked at once (the service checks it again on
 * SUBMIT_REVIEW). A milestone a member executes is greyed out among those they may approve, and
 * back (BR-A07). Every row is sent as shown, so the service's problems land on the right row.
 */
export function MembersStep({
  milestones,
  members,
  signers,
  signerRoles,
  templateName,
  approvalPolicy,
  problems,
  busy,
  onSubmit,
  footer,
}: Props) {
  const { t } = useTranslation("contracts");
  const { t: td } = useTranslation("domain");
  const { t: tc } = useTranslation("common");
  const errorText = useErrorText();
  const user = useCurrentUser();
  const [rows, setRows] = useState(() => toMemberRows(members));
  // The template fixes the turns (CodeCash): one per role, in its order; only the people are picked.
  const roles = signerRoles ? signerRoles.split(";") : [];
  const fixed = roles.length > 0;
  const [order, setOrder] = useState<Signer[]>(() =>
    fixed ? signersForRoles(roles, signers) : signers,
  );

  const memberProblem = (index: number, field: string) =>
    problems.members[index]?.[field];
  const signerProblem = (index: number, field: string) =>
    problems.signers[index]?.[field];
  const changeMember = (index: number, patch: Partial<MemberRow>) =>
    setRows((current) =>
      current.map((row, i) => (i === index ? { ...row, ...patch } : row)),
    );
  const changeSigner = (index: number, patch: Partial<Signer>) =>
    setOrder((current) =>
      current.map((signer, i) =>
        i === index ? { ...signer, ...patch } : signer,
      ),
    );
  // "MS2 · Giao hàng": the milestone as the drafter knows it, not a bare number.
  // `party` set: the milestones that member may carry out (BR-A06); the others are greyed out,
  // except one already chosen (an older draft), which stays removable.
  const sequenceOptions = (
    taken: number[],
    party?: Party,
    chosen: number[] = [],
  ) =>
    milestones.map((m) => ({
      value: m.sequence,
      label: t("draft.members.milestoneLabel", {
        no: m.sequence,
        name: td(`milestoneType.${m.type}`, { defaultValue: m.name }),
      }),
      disabled:
        taken.includes(m.sequence) ||
        (!!party && !canExecute(party, m) && !chosen.includes(m.sequence)),
    }));
  /** Fills a team that passes BR-A06 and BR-A07; the people already listed stay. */
  const fillSample = () => {
    const sample = suggestTeam(
      milestones,
      user.id,
      DEMO_SUPPLIER_ID,
      fixed ? roles : undefined,
    );
    const ids = new Set(sample.rows.map((row) => row.userId));
    setRows((current) => [
      // A role already given stays (the drafter's choice, or the creator's own).
      ...sample.rows.map((row) => ({
        ...row,
        role:
          current.find((item) => item.userId.trim() === row.userId)?.role ??
          row.role,
      })),
      ...current.filter(
        (row) => row.userId.trim() && !ids.has(row.userId.trim()),
      ),
    ]);
    setOrder((current) =>
      current.some((signer) => signer.userId) ? current : sample.signers,
    );
  };
  const who = (userId: string) =>
    userId === user.id
      ? t("draft.members.you", { name: user.displayName })
      : userId;
  const partyOptions = PARTIES.map((value) => ({
    value,
    label: td(`side.${value}`),
  }));
  // Only the documents of the member's own party (BR-A06): a wrong side cannot be picked.
  const eventOptions = (party: Party) =>
    EVENT_TYPES.filter((value) => EVENT_SIDE[value] === party).map((value) => ({
      value,
      label: td(`eventType.${value}`),
    }));
  // The roles of the member's party; a role outside the list (an organisation's own) stays shown.
  const roleOptions = (row: MemberRow) =>
    [
      ...MEMBER_ROLES[row.party],
      ...(row.role && !MEMBER_ROLES[row.party].includes(row.role)
        ? [row.role]
        : []),
    ].map((value) => ({
      value,
      label: tc(`roles.${value}.name`, { defaultValue: value }),
    }));
  // A template's turn takes only members who fit it (party, and role when they have one).
  const membersOf = (party: Party, role?: string) =>
    rows
      .filter(
        (row) =>
          row.party === party &&
          row.userId.trim() &&
          (!role || fitsTurn(row, role)),
      )
      .map((row) => ({
        value: row.userId.trim(),
        label: row.role
          ? `${who(row.userId.trim())} · ${tc(`roles.${row.role}.name`, { defaultValue: row.role })}`
          : who(row.userId.trim()),
      }));
  const turnProblem = (signer: Signer, index: number) => {
    if (!signer.userId) return undefined;
    if (!isMemberSigner(signer, rows)) return "INVALID_SIGNER";
    const member = rows.find((row) => row.userId.trim() === signer.userId);
    return fixed && member && !fitsTurn(member, roles[index])
      ? "SIGNER_ORDER_MISMATCH"
      : undefined;
  };
  const missingRoles = missingApprovalRoles(rows, approvalPolicy, milestones);
  // Said before sending (the service checks it on SUBMIT_REVIEW): red once it refused the draft.
  const roleGap =
    approvalPolicy && missingRoles.length ? (
      <Alert
        type={
          problems.members[-1]?.row === "APPROVAL_ROLE_MISSING"
            ? "error"
            : "warning"
        }
        showIcon
        style={{ marginBottom: 12 }}
        data-testid="approval-role-gap"
        title={t("draft.members.approvalRolesMissing", {
          policy: td(`policy.${approvalPolicy}`),
          roles: missingRoles
            .map((role) => tc(`roles.${role}.name`))
            .join(", "),
        })}
      />
    ) : null;
  const listAlert = (list: Problems) => {
    // The policy's missing roles are said by `roleGap`, which names them.
    if (list[-1]?.row === "APPROVAL_ROLE_MISSING") return null;
    const text = errorText(list[-1]?.row);
    return text ? (
      <Alert type="error" showIcon title={text} style={{ marginBottom: 12 }} />
    ) : null;
  };

  return (
    <Space orientation="vertical" size={24} style={{ width: "100%" }}>
      <Alert type="info" showIcon title={t("draft.members.intro")} />

      <StepSection title={t("draft.members.membersTitle")}>
        <Flex justify="flex-end" style={{ marginTop: -36, marginBottom: 8 }}>
          <DemoFillButton onClick={fillSample} testId="members-demo-fill" />
        </Flex>
        {roleGap}
        {listAlert(problems.members)}
        <Table<MemberRow>
          size="small"
          rowKey={(_, index) => String(index)}
          dataSource={rows}
          pagination={false}
          // Every column keeps its width; the table scrolls sideways when the page is narrower.
          tableLayout="fixed"
          scroll={{ x: 1106 }}
          columns={[
            {
              key: "userId",
              title: t("draft.members.userId"),
              width: 130,
              render: (_, row, index) => (
                <FieldError code={memberProblem(index, "userId")}>
                  <Input
                    value={row.userId}
                    placeholder={t("draft.members.userIdPlaceholder")}
                    aria-label={t("draft.members.userId")}
                    onChange={(e) =>
                      changeMember(index, { userId: e.target.value })
                    }
                  />
                  {row.userId.trim() === user.id ? (
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      {who(user.id)}
                    </Typography.Text>
                  ) : null}
                </FieldError>
              ),
            },
            {
              key: "party",
              title: t("draft.members.party"),
              width: 140,
              render: (_, row, index) => (
                <Select
                  value={row.party}
                  options={partyOptions}
                  aria-label={t("draft.members.party")}
                  style={{ width: "100%" }}
                  // Milestones, documents and roles of the other party no longer fit (BR-A06).
                  onChange={(party: Party) =>
                    changeMember(index, {
                      party,
                      executes: row.executes.filter((sequence) =>
                        milestones.some(
                          (m) =>
                            m.sequence === sequence && canExecute(party, m),
                        ),
                      ),
                      role: isOtherSideRole(row.role, party)
                        ? undefined
                        : row.role,
                      eventTypes: row.eventTypes.filter(
                        (event) => EVENT_SIDE[event] === party,
                      ),
                    })
                  }
                />
              ),
            },
            {
              key: "role",
              title: t("draft.members.role"),
              width: 160,
              render: (_, row, index) => (
                <FieldError code={memberProblem(index, "role")}>
                  <Select
                    value={row.role}
                    allowClear
                    placeholder={t("draft.members.pickRole")}
                    options={roleOptions(row)}
                    aria-label={t("draft.members.role")}
                    style={{ width: "100%" }}
                    onChange={(role?: string) => changeMember(index, { role })}
                    data-testid="member-role"
                  />
                </FieldError>
              ),
            },
            {
              key: "executes",
              title: t("draft.members.executes"),
              width: 210,
              render: (_, row, index) => (
                <Select
                  mode="multiple"
                  value={row.executes}
                  placeholder={t("draft.members.pickMilestones")}
                  options={sequenceOptions(
                    row.approves,
                    row.party,
                    row.executes,
                  )}
                  aria-label={t("draft.members.executes")}
                  style={{ width: "100%" }}
                  onChange={(executes: number[]) =>
                    changeMember(index, { executes })
                  }
                />
              ),
            },
            {
              key: "approves",
              title: t("draft.members.approves"),
              width: 190,
              render: (_, row, index) => (
                <FieldError
                  code={
                    memberProblem(index, "duties") ??
                    (sodClash(row).length ? "SOD_CONFLICT" : undefined)
                  }
                >
                  <Select
                    mode="multiple"
                    value={row.approves}
                    placeholder={t("draft.members.pickMilestones")}
                    options={sequenceOptions(row.executes)}
                    aria-label={t("draft.members.approves")}
                    style={{ width: "100%" }}
                    onChange={(approves: number[]) =>
                      changeMember(index, { approves })
                    }
                  />
                </FieldError>
              ),
            },
            {
              key: "eventTypes",
              title: t("draft.members.eventTypes"),
              width: 220,
              render: (_, row, index) => (
                <FieldError code={memberProblem(index, "eventTypes")}>
                  <Select
                    mode="multiple"
                    value={row.eventTypes}
                    aria-label={t("draft.members.eventTypes")}
                    style={{ width: "100%" }}
                    placeholder={t("draft.members.pickDocuments")}
                    options={eventOptions(row.party)}
                    onChange={(eventTypes) =>
                      changeMember(index, { eventTypes })
                    }
                  />
                </FieldError>
              ),
            },
            {
              key: "remove",
              width: 56,
              render: (_, __, index) => (
                <Button
                  type="text"
                  danger
                  icon={<DeleteOutlined />}
                  aria-label={t("draft.members.remove")}
                  onClick={() =>
                    setRows((current) => current.filter((_, i) => i !== index))
                  }
                />
              ),
            },
          ]}
        />
        <Button
          icon={<PlusOutlined />}
          style={{ marginTop: 12 }}
          onClick={() => setRows((current) => [...current, emptyMember()])}
          data-testid="member-add"
        >
          {t("draft.members.add")}
        </Button>
      </StepSection>

      <StepSection title={t("draft.members.signersTitle")}>
        <Typography.Paragraph type="secondary">
          {fixed
            ? t("draft.members.signersByTemplate")
            : t("draft.members.signersHint")}
        </Typography.Paragraph>
        {listAlert(problems.signers)}
        <Space orientation="vertical" size={12} style={{ width: "100%" }}>
          {order.map((signer, index) => (
            <div key={index} className={styles.signer} data-testid="signer-row">
              <span
                className={`${styles.badge} ${styles[signer.party]}`}
                aria-label={t("draft.members.signerOrder", {
                  order: index + 1,
                })}
              >
                {index + 1}
              </span>
              {fixed ? (
                <span className={styles.role} data-testid="signer-role">
                  {tc(`roles.${roles[index]}.name`)}
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    {td(`side.${signer.party}`)}
                  </Typography.Text>
                </span>
              ) : (
                <Select
                  value={signer.party}
                  options={partyOptions}
                  aria-label={t("draft.members.party")}
                  onChange={(party: Party) =>
                    changeSigner(index, { party, userId: "" })
                  }
                />
              )}
              <FieldError
                code={
                  signerProblem(index, "userId") ?? turnProblem(signer, index)
                }
              >
                <Select
                  value={signer.userId || undefined}
                  options={membersOf(
                    signer.party,
                    fixed ? roles[index] : undefined,
                  )}
                  style={{ width: "100%" }}
                  placeholder={t("draft.members.signerPick")}
                  aria-label={t("draft.members.userId")}
                  onChange={(userId: string) => changeSigner(index, { userId })}
                />
              </FieldError>
              {fixed ? (
                <span />
              ) : (
                <SignerOrderActions
                  first={index === 0}
                  last={index === order.length - 1}
                  onUp={() => setOrder((current) => move(current, index, -1))}
                  onDown={() => setOrder((current) => move(current, index, 1))}
                  onRemove={() =>
                    setOrder((current) => current.filter((_, i) => i !== index))
                  }
                />
              )}
            </div>
          ))}
          <div className={styles.footer}>
            <Button
              icon={<PlusOutlined />}
              style={fixed ? { visibility: "hidden" } : undefined}
              disabled={fixed || order.length >= MAX_SIGNERS}
              onClick={() =>
                setOrder((current) => [
                  ...current,
                  { party: "BUYER", userId: "" },
                ])
              }
              data-testid="signer-add"
            >
              {t("draft.members.addSigner")}
            </Button>
            <Typography.Text type="secondary" data-testid="signer-count">
              {fixed
                ? t("draft.members.signerTurns", {
                    count: order.length,
                    name: templateName,
                  })
                : t("draft.members.signerCount", {
                    count: order.length,
                    max: MAX_SIGNERS,
                  })}
            </Typography.Text>
          </div>
        </Space>
      </StepSection>

      <Flex justify="flex-end" gap={8} wrap>
        {footer}
        <Button
          type="primary"
          loading={busy}
          onClick={() => onSubmit(rows, order)}
          data-testid="members-submit"
        >
          {t("draft.members.save")}
        </Button>
      </Flex>
    </Space>
  );
}

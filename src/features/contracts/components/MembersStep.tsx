import { useState } from "react";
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
import { usePeople } from "../hooks/usePeople";
import { useErrorText } from "../lib/errorText";
import {
  EVENT_SIDE,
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
import { UploadSigningSection } from "./UploadSigningSection";

type Problems = Record<number, Record<string, string>>;

interface Props {
  milestones: Milestone[];
  members: Member[];
  signers: Signer[];
  /** The template's signing order ("SUPPLIER;CONTRACT_OWNER"); none on drafts made before it was kept. */
  signerRoles?: string;
  /** The template's id and name, shown with its turns. */
  templateId?: string;
  templateName?: string;
  /** The approval policy: the roles that approve each milestone, which buyer members must hold. */
  approvalPolicy?: ApprovalPolicy;
  /** The contract's supplier company, whose people are offered for supplier rows. */
  supplierId?: string;
  problems: { members: Problems; signers: Problems };
  busy: boolean;
  /** Saves the members and the signers; the page then opens the contract for review. */
  onSubmit: (rows: MemberRow[], signers: Signer[]) => void;
  /** Opens the contract for review without saving: nothing on this step was changed. */
  onReview?: () => void;
}

const PARTIES: Party[] = ["BUYER", "SUPPLIER"];
/** Lower case without Vietnamese accents: "Vũ Thanh Hà" → "vu thanh ha". */
const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
/** Whether every word typed appears in the person's name or email, as the directory searches. */
export const matchesPerson = (text: string, input: string) => {
  const haystack = plain(text);
  return plain(input)
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => haystack.includes(word));
};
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
  templateId,
  templateName,
  approvalPolicy,
  supplierId,
  problems,
  busy,
  onSubmit,
  onReview,
}: Props) {
  const { t } = useTranslation("contracts");
  const { t: td } = useTranslation("domain");
  const { t: tc } = useTranslation("common");
  const errorText = useErrorText();
  const user = useCurrentUser();
  const people = usePeople(supplierId);
  const [rows, setRows] = useState(() => toMemberRows(members));
  // The template fixes the turns (CodeCash): one per role, in its order; only the people are picked.
  const roles = signerRoles ? signerRoles.split(";") : [];
  const fixed = roles.length > 0;
  const [order, setOrder] = useState<Signer[]>(() =>
    fixed ? signersForRoles(roles, signers) : signers,
  );
  // What the step showed when it opened: going on to the review saves only when it changed,
  // so the people chosen here are never left behind.
  const [opened] = useState(() => JSON.stringify([rows, order]));
  const changed = JSON.stringify([rows, order]) !== opened;

  const memberProblem = (index: number, field: string) =>
    problems.members[index]?.[field];
  const signerProblem = (index: number, field: string) =>
    problems.signers[index]?.[field];
  const changeMember = (index: number, patch: Partial<MemberRow>) =>
    setRows((current) =>
      current.map((row, i) => (i === index ? { ...row, ...patch } : row)),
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
  // A name instead of the id once the directory knows the person, as CodeCash showed signers.
  const who = (userId: string) =>
    userId === user.id
      ? t("draft.members.you", { name: user.displayName })
      : (people.find(userId)?.name ?? userId);
  /**
   * The people of the row's company. The box shows the name only; the list adds the email and the
   * job title to tell people apart, and the search matches the name or the email.
   */
  const personOptions = (row: MemberRow, index: number) => {
    const list = people.listFor(row.party) ?? [];
    const options = list.map((person) => ({
      value: person.userId,
      label: who(person.userId),
      detail: [person.email, person.title].filter(Boolean).join(" · "),
      search: `${person.name} ${person.email}`,
      // Each person is listed once (INVALID_MEMBER otherwise): one already on another row is greyed.
      disabled: rows.some(
        (other, i) => i !== index && other.userId.trim() === person.userId,
      ),
    }));
    const id = row.userId.trim();
    // Someone named before (an older draft) who is not in the list stays shown and removable.
    return id && !list.some((person) => person.userId === id)
      ? [{ value: id, label: who(id), detail: "", search: id }, ...options]
      : options;
  };
  /** Picking a person also gives their role when it is one of the party's member roles. */
  const pickPerson = (index: number, row: MemberRow, userId?: string) => {
    const person = userId ? people.find(userId) : undefined;
    changeMember(index, {
      userId: userId ?? "",
      role:
        person && MEMBER_ROLES[row.party].includes(person.role)
          ? person.role
          : row.role,
    });
  };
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
          scroll={{ x: 1236 }}
          columns={[
            {
              key: "userId",
              title: t("draft.members.person"),
              width: 260,
              render: (_, row, index) => (
                <FieldError code={memberProblem(index, "userId")}>
                  {people.listFor(row.party) ? (
                    <Select
                      showSearch
                      allowClear
                      value={row.userId.trim() || undefined}
                      options={personOptions(row, index)}
                      // "vu thanh" finds "Vũ Thanh Hà": every word, without accents or case.
                      filterOption={(input, option) =>
                        matchesPerson(option?.search ?? "", input)
                      }
                      // Wider than the column, so the email and title read in full.
                      popupMatchSelectWidth={340}
                      optionRender={(option) => (
                        <div data-testid="person-option">
                          <div style={{ fontWeight: 500 }}>
                            {option.data.label}
                          </div>
                          {option.data.detail ? (
                            <Typography.Text
                              type="secondary"
                              style={{ display: "block", fontSize: 12 }}
                            >
                              {option.data.detail}
                            </Typography.Text>
                          ) : null}
                        </div>
                      )}
                      // The email of the person chosen shows on hover; the box keeps the name.
                      labelRender={({ label, value }) => (
                        <span title={people.find(String(value))?.email}>
                          {label}
                        </span>
                      )}
                      placeholder={t("draft.members.pickPerson")}
                      aria-label={t("draft.members.person")}
                      style={{ width: "100%" }}
                      onChange={(userId?: string) =>
                        pickPerson(index, row, userId)
                      }
                      data-testid="member-person"
                    />
                  ) : (
                    // The directory could not be read: the id is typed, as before it existed.
                    <Input
                      value={row.userId}
                      placeholder={t("draft.members.userIdPlaceholder")}
                      aria-label={t("draft.members.userId")}
                      onChange={(e) =>
                        changeMember(index, { userId: e.target.value })
                      }
                    />
                  )}
                  {!people.listFor(row.party) &&
                  row.userId.trim() === user.id ? (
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

      <UploadSigningSection
        signers={order}
        setSigners={setOrder}
        move={(index, by) => setOrder((current) => move(current, index, by))}
        peopleFor={membersOf}
        roles={roles}
        templateId={templateId}
        templateName={templateName}
        problemOf={(signer, index) =>
          signerProblem(index, "userId") ?? turnProblem(signer, index)
        }
        listProblem={listAlert(problems.signers)}
      />

      <Flex justify="flex-end" gap={8} wrap>
        {onReview ? (
          <Button
            disabled={busy}
            onClick={() => (changed ? onSubmit(rows, order) : onReview())}
            data-testid="draft-to-review"
          >
            {t("draft.toReview")}
          </Button>
        ) : null}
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

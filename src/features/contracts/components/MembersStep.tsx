import "../registerLocales";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  Alert,
  App,
  Button,
  Flex,
  Input,
  Segmented,
  Select,
  Space,
  Table,
  Typography,
} from "antd";
import {
  CheckSquareOutlined,
  DeleteOutlined,
  PlusOutlined,
} from "@ant-design/icons";
import { SplitView } from "@/shared/ui/SplitView";
import { useCurrentUser } from "@/shared/auth/session";
import { DemoFillButton } from "@/shared/ui/DemoFillButton";
import { usePeople } from "../hooks/usePeople";
import { useEvidenceTypes } from "../hooks/useCatalog";
import { useErrorText } from "../lib/errorText";
import {
  dutiesFor,
  runGaps,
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
  type ApprovalPolicy,
  type Member,
  type Milestone,
  type Party,
  type Signer,
} from "../types";
import { APPROVAL_ROLES } from "../lib/digitize";
import { FieldError } from "./FieldError";
import { MilestoneTeam } from "./MilestoneTeam";
import styles from "./MilestoneTeam.module.css";
import { StepSection } from "./StepSection";
import { UploadSigningSection } from "./UploadSigningSection";

type Problems = Record<number, Record<string, string>>;
type View = "milestones" | "people";
/** "Vũ Thanh Hà" → "VH": the first and last words' letters, for the member's badge. */
const initials = (name: string) => {
  const words = name
    .replace(/^.*·\s*/, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return words.length
    ? (
        words[0][0] + (words.length > 1 ? words[words.length - 1][0] : "")
      ).toUpperCase()
    : "?";
};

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
  supplierId?: string | null;
  /**
   * Some term is beyond the company's playbook fallback: a legal reviewer (or the controller)
   * must approve it before signing, and sees the draft only as a member.
   */
  deviationRequired?: boolean;
  problems: { members: Problems; signers: Problems };
  busy: boolean;
  /** Saves the members and the signers; the page then opens the contract for review. */
  /**
   * Saves the step; with `send`, the draft then goes straight to signing (SEND_TO_SIGN) and
   * on to its signature positions.
   */
  onSubmit: (rows: MemberRow[], signers: Signer[], send: boolean) => void;
  /** Opens the contract without saving: nothing on this step was changed. */
  onReview?: () => void;
  /** The last look before sending (`SendReview`), shown above the buttons. */
  review?: ReactNode;
  /** The contract alongside the live team and signing order. */
  preview?: (rows: MemberRow[], signers: Signer[]) => ReactNode;
  /** Whether the drafter confirmed that look; sending waits for it. */
  sendReady?: boolean;
}

const PARTIES: Party[] = ["BUYER", "SUPPLIER"];
/** Who approves a deviation from the playbook (the service checks again). */
const DEVIATION_APPROVERS = ["LEGAL_REVIEWER", "ADMIN_AUDITOR"];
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
/** The supplier account of the demo data, when the supplier's people cannot be read. */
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
  deviationRequired,
  problems,
  busy,
  onSubmit,
  onReview,
  review,
  preview,
  sendReady = true,
}: Props) {
  const { t } = useTranslation("contracts");
  const { t: td } = useTranslation("domain");
  const evidence = useEvidenceTypes();
  const { t: tc } = useTranslation("common");
  const errorText = useErrorText();
  const user = useCurrentUser();
  const { message } = App.useApp();
  const people = usePeople(supplierId);
  const [rows, setRows] = useState(() => toMemberRows(members));
  // By milestone (who carries out and approves each one) or by person (one table): the same rows.
  const [view, setView] = useState<View>("milestones");
  // The template fixes the turns: one per role, in its order; only the people are picked.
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
  /**
   * A role picked ticks what that role does (`dutiesFor`): its milestones and documents, from the
   * milestones' documents and the approval policy; the drafter edits them afterwards.
   */
  const withDuties = (row: MemberRow, role?: string): Partial<MemberRow> => ({
    role,
    ...(role !== row.role
      ? dutiesFor(role, row.party, milestones, approvalPolicy, evidence.sideOf)
      : undefined),
  });
  const addMember = () => setRows((current) => [...current, emptyMember()]);
  /** Every member with a role gets that role's milestones and documents again. */
  const fillDuties = () =>
    setRows((current) =>
      current.map((row) => ({
        ...row,
        ...dutiesFor(
          row.role,
          row.party,
          milestones,
          approvalPolicy,
          evidence.sideOf,
        ),
      })),
    );
  /** An approver role the approval policy does not ask for: it has nothing to approve. */
  const idleApprover = (row: MemberRow) =>
    !!row.role &&
    ["FINANCE_APPROVER", "SECONDARY_APPROVER"].includes(row.role) &&
    !(approvalPolicy && APPROVAL_ROLES[approvalPolicy].includes(row.role));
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
        (!!party &&
          !canExecute(party, m, evidence.sideOf) &&
          !chosen.includes(m.sequence)),
    }));
  /** Fills a team that passes BR-A06 and BR-A07; the people already listed stay. */
  /**
   * The supplier's person the sample proposes: a representative of this contract's supplier (the
   * role that signs and submits its documents), the demo account only when the list cannot be
   * read. None yet (a company that just signed up has only its administrator): say how to get one.
   */
  const sampleSupplier = () => {
    if (!supplierId) return undefined;
    const list = people.listFor("SUPPLIER");
    if (list === null) return DEMO_SUPPLIER_ID;
    return list.find((person) => person.role === "SUPPLIER")?.userId;
  };
  const fillSample = (quiet = false) => {
    const supplierPerson = sampleSupplier();
    if (!supplierPerson) {
      if (quiet) return;
      void message.warning(
        t(
          supplierId
            ? "draft.members.noSupplierRep"
            : "draft.members.noSupplierAccount",
        ),
      );
      return;
    }
    // Another buyer person whose role does not approve: they take the buyer's work the owner
    // alone would approve (BR-A07 by role), e.g. under "Chủ hợp đồng duyệt".
    const approving = approvalPolicy ? APPROVAL_ROLES[approvalPolicy] : [];
    const colleague = (people.listFor("BUYER") ?? []).find(
      (person) =>
        person.userId !== user.id &&
        MEMBER_ROLES.BUYER.includes(person.role) &&
        person.role !== "CONTRACT_OWNER" &&
        !approving.includes(person.role),
    );
    // The buyer's contract officer submits the buyer's documents; finance orders the payments.
    const buyers = people.listFor("BUYER") ?? [];
    const withRole = (role: string) =>
      buyers.find((person) => person.userId !== user.id && person.role === role)
        ?.userId;
    const sample = suggestTeam(
      milestones,
      user.id,
      supplierPerson,
      fixed ? roles : undefined,
      evidence.sideOf,
      {
        policy: approvalPolicy,
        officer: withRole("LEGAL_REVIEWER"),
        finance: withRole("FINANCE_APPROVER"),
        colleague: colleague && {
          userId: colleague.userId,
          role: colleague.role,
        },
      },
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
  // A draft that has only its creator opens with the sample team once both directories are read,
  // so the pickers have people in them; one with any duty already set is never overwritten.
  const sampled = useRef(false);
  const directoriesRead =
    people.listFor("BUYER") !== null &&
    (!supplierId || people.listFor("SUPPLIER") !== null);
  useEffect(() => {
    if (sampled.current || !directoriesRead) return;
    sampled.current = true;
    const untouched =
      rows.length === 1 &&
      rows[0].userId.trim() === user.id &&
      rows.every(
        (row) =>
          !row.executes.length &&
          !row.approves.length &&
          !row.eventTypes.length,
      );
    if (untouched) fillSample(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [directoriesRead]);
  // A name instead of the id once the directory knows the person.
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
      ...withDuties(
        row,
        person && MEMBER_ROLES[row.party].includes(person.role)
          ? person.role
          : row.role,
      ),
    });
  };
  const partyOptions = PARTIES.map((value) => ({
    value,
    label: td(`side.${value}`),
  }));
  // Only the documents of the member's own party (BR-A06): a wrong side cannot be picked.
  const eventOptions = (party: Party, keep: string[]) =>
    evidence.options(party, keep);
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
      }))
      // The company's other people: picking one as a signer also adds them as a member.
      .concat(
        (people.listFor(party) ?? [])
          .filter(
            (person) =>
              !rows.some((row) => row.userId.trim() === person.userId) &&
              (!role || person.role === role),
          )
          .map((person) => ({
            value: person.userId,
            label: `${person.name || person.userId} · ${tc(`roles.${person.role}.name`, { defaultValue: person.role })} (${t("draft.members.addedOnPick")})`,
          })),
      );
  /** Signers picked from the directory join the contract as members, with their role. */
  const pickSigners = (next: Signer[]) => {
    const missing = next.filter(
      (signer) =>
        signer.userId &&
        !rows.some((row) => row.userId.trim() === signer.userId),
    );
    if (missing.length)
      setRows((current) => [
        ...current,
        ...missing.flatMap((signer) => {
          const person = (people.listFor(signer.party) ?? []).find(
            (item) => item.userId === signer.userId,
          );
          return person
            ? [
                {
                  userId: person.userId,
                  party: signer.party,
                  role: MEMBER_ROLES[signer.party].includes(person.role)
                    ? person.role
                    : undefined,
                  executes: [],
                  approves: [],
                  eventTypes: [],
                } satisfies MemberRow,
              ]
            : [];
        }),
      ]);
    setOrder(next);
  };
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
  // What would leave the signed contract stuck (the service refuses to send it): said as it is
  // being staffed, so the drafter is never left with a contract nobody can carry on.
  const gaps = runGaps(rows, milestones, evidence.sideOf);
  const gapLines = [
    ...(gaps.payer ? [t("draft.members.runGapPayer")] : []),
    ...(["BUYER", "SUPPLIER"] as const).flatMap((party) => {
      const list = gaps.submitters
        .filter((gap) => gap.party === party)
        .map((gap) => gap.sequence);
      return list.length
        ? [
            t(`draft.members.runGapSubmitter.${party}`, {
              milestones: list.join(", "),
            }),
          ]
        : [];
    }),
  ];
  const runGap = gapLines.length ? (
    <Alert
      type={
        ["PAYER_MISSING", "EVIDENCE_ROLE_MISSING"].includes(
          problems.members[-1]?.row ?? "",
        )
          ? "error"
          : "warning"
      }
      showIcon
      style={{ marginBottom: 12 }}
      data-testid="run-gap"
      title={t("draft.members.runGapTitle")}
      description={
        <>
          <ul style={{ margin: 0, paddingInlineStart: 18 }}>
            {gapLines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          {t("draft.members.runGapHint")}
        </>
      }
    />
  ) : null;
  const deviationGap =
    deviationRequired &&
    !rows.some(
      (row) =>
        row.party === "BUYER" && DEVIATION_APPROVERS.includes(row.role ?? ""),
    ) ? (
      <Alert
        type="warning"
        showIcon
        style={{ marginBottom: 12 }}
        data-testid="deviation-reviewer-gap"
        title={t("draft.members.deviationReviewerMissing", {
          roles: DEVIATION_APPROVERS.map((role) =>
            tc(`roles.${role}.name`),
          ).join(t("draft.members.or")),
        })}
      />
    ) : null;
  const listAlert = (list: Problems) => {
    // The policy's missing roles are said by `roleGap`, which names them.
    if (
      [
        "APPROVAL_ROLE_MISSING",
        "PAYER_MISSING",
        "EVIDENCE_ROLE_MISSING",
      ].includes(list[-1]?.row ?? "")
    )
      return null;
    const text = errorText(list[-1]?.row);
    return text ? (
      <Alert type="error" showIcon title={text} style={{ marginBottom: 12 }} />
    ) : null;
  };

  // The member's own fields, shared by the table ("Theo người") and the team cards ("Theo mốc").
  const personField = (row: MemberRow, index: number) => (
    <FieldError code={memberProblem(index, "userId")}>
      {people.listFor(row.party) ? (
        <Select
          size="small"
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
              <div style={{ fontWeight: 500 }}>{option.data.label}</div>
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
            <span title={people.find(String(value))?.email}>{label}</span>
          )}
          placeholder={t("draft.members.pickPerson")}
          aria-label={t("draft.members.person")}
          style={{ width: "100%" }}
          onChange={(userId?: string) => pickPerson(index, row, userId)}
          data-testid="member-person"
        />
      ) : (
        // The directory could not be read: the id is typed, as before it existed.
        <Input
          value={row.userId}
          placeholder={t("draft.members.userIdPlaceholder")}
          aria-label={t("draft.members.userId")}
          onChange={(e) => changeMember(index, { userId: e.target.value })}
        />
      )}
      {!people.listFor(row.party) && row.userId.trim() === user.id ? (
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          {who(user.id)}
        </Typography.Text>
      ) : null}
    </FieldError>
  );
  const partyField = (row: MemberRow, index: number) => (
    <Select
      size="small"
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
                m.sequence === sequence &&
                canExecute(party, m, evidence.sideOf),
            ),
          ),
          role: isOtherSideRole(row.role, party) ? undefined : row.role,
          eventTypes: row.eventTypes.filter(
            (event) => evidence.sideOf(event) === party,
          ),
        })
      }
    />
  );
  const roleField = (row: MemberRow, index: number) => (
    <FieldError code={memberProblem(index, "role")}>
      <Select
        size="small"
        value={row.role}
        allowClear
        placeholder={t("draft.members.pickRole")}
        options={roleOptions(row)}
        aria-label={t("draft.members.role")}
        style={{ width: "100%" }}
        onChange={(role?: string) => changeMember(index, withDuties(row, role))}
        data-testid="member-role"
      />
      {idleApprover(row) && approvalPolicy ? (
        <Typography.Text
          type="secondary"
          className={styles.roleHint}
          title={t("draft.members.roleIdle", {
            policy: td(`policy.${approvalPolicy}`),
          })}
          data-testid="member-role-idle"
        >
          {t("draft.members.roleIdle", {
            policy: td(`policy.${approvalPolicy}`),
          })}
        </Typography.Text>
      ) : null}
    </FieldError>
  );
  const removeButton = (index: number) => (
    <Button
      type="text"
      danger
      icon={<DeleteOutlined />}
      aria-label={t("draft.members.remove")}
      onClick={() =>
        setRows((current) => current.filter((_, i) => i !== index))
      }
    />
  );

  const editor = (
    <Space
      orientation="vertical"
      size={16}
      className={styles.workspace}
      style={{ width: "100%" }}
    >
      <Alert type="info" showIcon title={t("draft.members.intro")} />

      <StepSection title={t("draft.members.membersTitle")}>
        <Flex
          justify="space-between"
          align="center"
          gap={8}
          wrap
          style={{ marginBottom: 12 }}
        >
          <Segmented<View>
            size="small"
            value={view}
            onChange={setView}
            options={[
              { value: "milestones", label: t("draft.members.viewMilestones") },
              { value: "people", label: t("draft.members.viewPeople") },
            ]}
            data-testid="members-view"
          />
          {/* What changes the members sits next to them, in both views. */}
          <Flex gap={8} wrap align="center">
            <Button
              icon={<PlusOutlined />}
              onClick={addMember}
              size="small"
              data-testid="member-add"
            >
              {t("draft.members.add")}
            </Button>
            <Button
              icon={<CheckSquareOutlined />}
              disabled={!rows.some((row) => row.role)}
              onClick={fillDuties}
              size="small"
              data-testid="member-fill-duties"
            >
              {t("draft.members.fillDuties")}
            </Button>
            <DemoFillButton
              onClick={() => fillSample()}
              testId="members-demo-fill"
            />
          </Flex>
        </Flex>
        {roleGap}
        {runGap}
        {deviationGap}
        {listAlert(problems.members)}
        {view === "milestones" ? (
          <Space orientation="vertical" size={16} style={{ width: "100%" }}>
            <div className={styles.team} data-testid="member-team">
              {rows.map((row, index) => {
                const duty =
                  memberProblem(index, "duties") ??
                  memberProblem(index, "eventTypes") ??
                  (sodClash(row).length ? "SOD_CONFLICT" : undefined);
                return (
                  <div
                    key={index}
                    className={[
                      styles.member,
                      row.party === "SUPPLIER" ? styles.supplier : "",
                    ].join(" ")}
                    data-testid="member-card"
                  >
                    <div className={styles.memberHead}>
                      <span className={styles.avatar} aria-hidden>
                        {initials(
                          row.userId.trim() ? who(row.userId.trim()) : "",
                        )}
                      </span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        {personField(row, index)}
                      </div>
                      {removeButton(index)}
                    </div>
                    <div className={styles.memberFields}>
                      {partyField(row, index)}
                      {roleField(row, index)}
                    </div>
                    {duty ? (
                      <Typography.Text type="danger" style={{ fontSize: 12 }}>
                        {errorText(duty)}
                      </Typography.Text>
                    ) : null}
                  </div>
                );
              })}
            </div>
            <MilestoneTeam
              milestones={milestones}
              rows={rows}
              onChange={setRows}
              approvalPolicy={approvalPolicy}
              sideOf={evidence.sideOf}
              docName={evidence.nameOf}
              who={who}
              directory={people.listFor}
            />
          </Space>
        ) : (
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
                render: (_, row, index) => personField(row, index),
              },
              {
                key: "party",
                title: t("draft.members.party"),
                width: 140,
                render: (_, row, index) => partyField(row, index),
              },
              {
                key: "role",
                title: t("draft.members.role"),
                width: 160,
                render: (_, row, index) => roleField(row, index),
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
                      options={eventOptions(row.party, row.eventTypes)}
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
                render: (_, __, index) => removeButton(index),
              },
            ]}
          />
        )}
      </StepSection>

      <UploadSigningSection
        signers={order}
        setSigners={pickSigners}
        move={(index, by) => setOrder((current) => move(current, index, by))}
        peopleFor={membersOf}
        emptyHint={t("draft.members.pickersEmpty")}
        roles={roles}
        templateId={templateId}
        templateName={templateName}
        problemOf={(signer, index) =>
          signerProblem(index, "userId") ?? turnProblem(signer, index)
        }
        listProblem={listAlert(problems.signers)}
      />

      {review}

      <Flex justify="flex-end" gap={8} wrap>
        {onReview ? (
          <Button
            disabled={busy}
            onClick={() =>
              changed ? onSubmit(rows, order, false) : onReview()
            }
            data-testid="draft-to-review"
          >
            {t("draft.toReview")}
          </Button>
        ) : null}
        <Button
          type="primary"
          loading={busy}
          disabled={!sendReady}
          title={sendReady ? undefined : t("draft.sendReview.confirmFirst")}
          onClick={() => onSubmit(rows, order, true)}
          data-testid="members-submit"
        >
          {t("draft.members.sendToSign")}
        </Button>
      </Flex>
    </Space>
  );
  return preview ? (
    <div data-testid="members-split">
      <SplitView
        storageKey="contract-members"
        defaultStart="36%"
        minStart={320}
        minEnd={620}
        stackEndFirst
        start={preview(rows, order)}
        end={editor}
      />
    </div>
  ) : (
    editor
  );
}

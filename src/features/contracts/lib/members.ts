import type {
  ApprovalPolicy,
  EventType,
  Member,
  Party,
  Signer,
} from "../types";
import { CUSTOM_MILESTONE } from "../types";
import { APPROVAL_ROLES } from "./digitize";

/** One member as the editor shows it: duties split into the milestones executed and approved. */
export interface MemberRow {
  userId: string;
  party: Party;
  role?: string;
  executes: number[];
  approves: number[];
  eventTypes: EventType[];
}

export function toMemberRows(members: Member[]): MemberRow[] {
  return members.map((member) => ({
    userId: member.userId,
    party: member.party,
    role: member.role,
    executes: dutiesOf(member, "EXECUTOR"),
    approves: dutiesOf(member, "APPROVER"),
    eventTypes: member.eventTypes ?? [],
  }));
}

const dutiesOf = (member: Member, duty: "EXECUTOR" | "APPROVER") =>
  (member.duties ?? [])
    .filter((item) => item.duty === duty)
    .map((item) => item.sequence)
    .sort((a, b) => a - b);

/**
 * The member list `PUT /contracts/{id}/members` takes, every row in screen order: the service's
 * problems (`members.2.userId`) then point at the row the user sees, a blank one included.
 */
export function toMembers(rows: MemberRow[]): Member[] {
  return rows.map((row) => ({
    userId: row.userId.trim(),
    party: row.party,
    ...(row.role ? { role: row.role } : {}),
    duties: [
      ...row.executes.map((sequence) => ({
        sequence,
        duty: "EXECUTOR" as const,
      })),
      ...row.approves.map((sequence) => ({
        sequence,
        duty: "APPROVER" as const,
      })),
    ],
    eventTypes: row.eventTypes,
  }));
}

/**
 * Milestones a member would both execute and approve (BR-A07). The editor greys those out; the
 * service refuses them with 422 SOD_CONFLICT.
 */
export const sodClash = (row: Pick<MemberRow, "executes" | "approves">) =>
  row.executes.filter((sequence) => row.approves.includes(sequence));

/** The most signers a contract has (`signers.maxItems`, openapi.yaml); the service checks it. */
export const MAX_SIGNERS = 4;

/** The signers `PATCH` takes, every row in order, so `signers.1.userId` is the second on screen. */
export const toSigners = (rows: Signer[]): Signer[] =>
  rows.map((row) => ({ party: row.party, userId: row.userId.trim() }));

/** Whether a signer is still a member of their party; the service requires it on SUBMIT_REVIEW. */
export const isMemberSigner = (signer: Signer, rows: MemberRow[]) =>
  rows.some(
    (row) => row.party === signer.party && row.userId.trim() === signer.userId,
  );

/** Moves a row one place up (-1) or down (+1); out of range leaves the order as it is. */
export function move<T>(rows: T[], index: number, by: -1 | 1): T[] {
  const target = index + by;
  if (index < 0 || target < 0 || target >= rows.length) return rows;
  const next = [...rows];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

/**
 * The party that submits each business document (BR-A06), as the service checks it
 * (`members.ts` `EVENT_SIDE`, decision policy pack): the buyer confirms, the supplier delivers.
 */
export const EVENT_SIDE: Record<EventType, Party> = {
  CONTRACT_SIGNED: "BUYER",
  KICKOFF_CONFIRMED: "BUYER",
  REQUIREMENTS_APPROVED: "BUYER",
  UAT_PASSED: "BUYER",
  ACCEPTANCE: "BUYER",
  DELIVERY: "SUPPLIER",
  INVOICE: "SUPPLIER",
  GO_LIVE: "SUPPLIER",
  SERVICE_ACTIVATED: "SUPPLIER",
  SERVICE_COMPLETED: "SUPPLIER",
  WARRANTY_COMPLETED: "SUPPLIER",
};

/**
 * Execution (TV4, `executions/milestones.ts`) and the decision engine (TV5, `policy/case4_btc.json`)
 * know only the Data Pack documents: a milestone asking for another one is never counted as
 * submitted and holds its payment. Until both read the submitting party from the package, a
 * document type added in the catalogue is flagged wherever it is offered.
 */
export const isEvaluated = (code: string) => code in EVENT_SIDE;

/** The party that submits a document code, or undefined for one it does not know. */
export type SideOf = (type: EventType) => Party | undefined;
export const builtInSide: SideOf = (type) =>
  EVENT_SIDE[type] as Party | undefined;

/**
 * A sample team that passes BR-A06 and BR-A07, for the "fill sample" button, the buyer as contract
 * owner and the supplier as supplier: each milestone is
 * carried out by every party with documents on it (a UAT with an invoice by both; one without
 * documents by the buyer), the buyer approves the milestones only the supplier carries out (never
 * their own), each submits the documents of their side, and both sign, buyer first. Only a suggestion: the drafter edits it and the service checks it again.
 */
export function suggestTeam(
  milestones: {
    sequence: number;
    type?: string;
    eventTypes?: EventType[];
    approval?: string;
  }[],
  buyerId: string,
  supplierId: string,
  /** The template's signing order; both parties, buyer first, when the draft has none. */
  signerRoles: string[] = ["CONTRACT_OWNER", "SUPPLIER"],
  /** The party of each document: the evidence catalogue's (`useEvidenceTypes`). */
  sideOf: SideOf = builtInSide,
  /**
   * BR-A07 by role: the approval policy and another buyer person (with their role, one that does
   * not approve). A buyer milestone the contract owner alone would approve is carried out by that
   * colleague, so the owner never signs off their own work.
   */
  approval: {
    policy?: ApprovalPolicy;
    colleague?: { userId: string; role?: string };
    /**
     * The buyer's contract officer (LEGAL_REVIEWER): the only buyer role execution lets submit the
     * buyer's documents, so with one the owner only approves.
     */
    officer?: string;
    /** The buyer's finance approver: orders the payment of eligible milestones, always on the team. */
    finance?: string;
  } = {},
): { rows: MemberRow[]; signers: Signer[] } {
  const sidesOf = (m: { eventTypes?: EventType[] }) =>
    new Set((m.eventTypes ?? []).map(sideOf));
  const by = (party: Party) =>
    milestones.filter((m) => {
      const sides = sidesOf(m);
      return sides.size ? sides.has(party) : party === "BUYER";
    });
  const documentsOf = (list: typeof milestones, party: Party) => [
    ...new Set(
      list.flatMap((m) =>
        (m.eventTypes ?? []).filter((event) => sideOf(event) === party),
      ),
    ),
  ];
  const documents = (party: Party) => documentsOf(by(party), party);
  const { policy, colleague, officer, finance } = approval;
  const approving = (m: (typeof milestones)[number], role: string) =>
    rolesApproving(m, policy).includes(role);
  const supplierRow: MemberRow = {
    userId: supplierId,
    party: "SUPPLIER",
    role: "SUPPLIER",
    executes: by("SUPPLIER").map((m) => m.sequence),
    approves: [],
    eventTypes: documents("SUPPLIER"),
  };
  const financeRow = (executes: number[]): MemberRow[] =>
    finance
      ? [
          {
            userId: finance,
            party: "BUYER",
            role: "FINANCE_APPROVER",
            executes: [],
            approves: milestones
              .filter(
                (m) =>
                  approving(m, "FINANCE_APPROVER") &&
                  !executes.includes(m.sequence),
              )
              .map((m) => m.sequence),
            eventTypes: [],
          },
        ]
      : [];
  const signers = signersForRoles(signerRoles, [], (role) =>
    role === "SUPPLIER"
      ? supplierId
      : role === "CONTRACT_OWNER"
        ? buyerId
        : role === "FINANCE_APPROVER"
          ? (finance ?? "")
          : "",
  );
  // With a contract officer: they carry out and document the buyer's work, the owner and the
  // policy's other roles approve it, finance pays. Nobody approves what they do (BR-A07).
  if (officer) {
    const buyerWork = by("BUYER");
    return {
      rows: [
        {
          userId: buyerId,
          party: "BUYER",
          role: "CONTRACT_OWNER",
          executes: [],
          approves: milestones
            .filter((m) => approving(m, "CONTRACT_OWNER"))
            .map((m) => m.sequence),
          eventTypes: [],
        },
        {
          userId: officer,
          party: "BUYER",
          role: "LEGAL_REVIEWER",
          executes: buyerWork.map((m) => m.sequence),
          approves: [],
          eventTypes: documentsOf(buyerWork, "BUYER"),
        },
        ...financeRow([]),
        supplierRow,
      ],
      signers,
    };
  }
  // Buyer work the owner alone would approve goes to the colleague (BR-A07 by role).
  const ownerOnly = (m: (typeof milestones)[number]) => {
    const roles = rolesApproving(m, policy);
    return roles.length > 0 && roles.every((role) => role === "CONTRACT_OWNER");
  };
  const handedOver = colleague ? by("BUYER").filter(ownerOnly) : [];
  const ownerWork = by("BUYER").filter((m) => !handedOver.includes(m));
  return {
    rows: [
      {
        userId: buyerId,
        party: "BUYER",
        role: "CONTRACT_OWNER",
        executes: ownerWork.map((m) => m.sequence),
        approves: by("SUPPLIER")
          .filter((m) => m.approval !== "NONE" && !sidesOf(m).has("BUYER"))
          .map((m) => m.sequence),
        eventTypes: documentsOf(ownerWork, "BUYER"),
      },
      ...(colleague && handedOver.length
        ? [
            {
              userId: colleague.userId,
              party: "BUYER" as const,
              role: colleague.role,
              executes: handedOver.map((m) => m.sequence),
              approves: [],
              eventTypes: documentsOf(handedOver, "BUYER"),
            },
          ]
        : []),
      ...(colleague?.userId === finance ? [] : financeRow([])),
      supplierRow,
    ],
    // The template's turns: the supplier's by the supplier, the owner's by the buyer, finance's
    // by the finance approver when there is one; others are left for the drafter to pick.
    signers,
  };
}

/** Documents execution counts as done by the signing itself: nobody submits them. */
const SIGNED_BY_SIGNING = new Set<string>(["CONTRACT_SIGNED"]);

/**
 * The role of each party allowed to submit its documents at execution (`evidence:submit` and
 * execution's party check): the buyer's contract officer, the supplier.
 */
export const SUBMITTER_ROLE: Record<Party, string> = {
  BUYER: "LEGAL_REVIEWER",
  SUPPLIER: "SUPPLIER",
};

/**
 * What would leave the contract stuck once signed, as the service checks it on SUBMIT_REVIEW and
 * SEND_TO_SIGN: no finance approver to order the payment (PAYER_MISSING), and milestones whose
 * documents of a party nobody holding that party's submitting role carries out
 * (EVIDENCE_ROLE_MISSING).
 */
export function runGaps(
  rows: Pick<MemberRow, "userId" | "party" | "role" | "executes">[],
  milestones: { sequence: number; eventTypes?: EventType[] }[],
  sideOf: SideOf = builtInSide,
): { payer: boolean; submitters: { sequence: number; party: Party }[] } {
  const staffed = rows.filter((row) => row.userId.trim());
  const submitters = milestones.flatMap((m) => {
    const sides = new Set(
      (m.eventTypes ?? [])
        .filter((event) => !SIGNED_BY_SIGNING.has(event))
        .map(sideOf),
    );
    return [...sides].flatMap((party) =>
      party &&
      !staffed.some(
        (row) =>
          row.party === party &&
          (row.role === SUBMITTER_ROLE[party] ||
            (party === "SUPPLIER" && !row.role)) &&
          row.executes.includes(m.sequence),
      )
        ? [{ sequence: m.sequence, party }]
        : [],
    );
  });
  return {
    payer: !staffed.some(
      (row) => row.party === "BUYER" && row.role === "FINANCE_APPROVER",
    ),
    submitters,
  };
}

/** The party a signing role belongs to: the supplier's own role, every other one the buyer's. */
export const partyOfRole = (role: string): Party =>
  role === "SUPPLIER" ? "SUPPLIER" : "BUYER";

/**
 * The roles a member may hold on a contract, by party (`ROLE_PARTY` of the service, which answers
 * 422 ROLE_WRONG_SIDE to a role of the other party): the template's signing order and the approval
 * policy name people by these roles.
 */
export const MEMBER_ROLES: Record<Party, string[]> = {
  BUYER: [
    "CONTRACT_OWNER",
    "LEGAL_REVIEWER",
    "FINANCE_APPROVER",
    "SECONDARY_APPROVER",
  ],
  SUPPLIER: ["SUPPLIER"],
};

/** Whether a role is one of the other party's, so a member of `party` cannot hold it. */
export const isOtherSideRole = (role: string | undefined, party: Party) =>
  !!role &&
  MEMBER_ROLES[party === "BUYER" ? "SUPPLIER" : "BUYER"].includes(role);

/**
 * Whether a member may take a template's signing turn: of the role's party, and of that role when
 * the member has one (the service checks the same on SUBMIT_REVIEW, SIGNER_ORDER_MISMATCH).
 */
export const fitsTurn = (
  member: Pick<MemberRow, "party" | "role">,
  role: string,
) =>
  member.party === partyOfRole(role) && (!member.role || member.role === role);

/**
 * The signers a template's signing order asks for (`signerRoles`, "SUPPLIER;CONTRACT_OWNER"): one
 * turn per role, of its party, filled from `current` where a signer of that turn already sits and
 * otherwise from `pick` (or left empty for the drafter to choose).
 */
export function signersForRoles(
  roles: string[],
  current: Signer[],
  pick: (role: string) => string = () => "",
): Signer[] {
  return roles.map((role, index) => {
    const party = partyOfRole(role);
    const kept = current[index];
    return kept && kept.party === party ? kept : { party, userId: pick(role) };
  });
}

/**
 * The roles the approval policy needs to approve the milestones that no buyer member holds yet:
 * execution waits on each of them, so the service refuses SUBMIT_REVIEW without them (422
 * APPROVAL_ROLE_MISSING). None when the policy is automatic or every milestone waives approval.
 */
export function missingApprovalRoles(
  rows: Pick<MemberRow, "party" | "role">[],
  policy: ApprovalPolicy | undefined,
  milestones: { approval?: string }[],
): string[] {
  if (!policy || milestones.every((m) => m.approval === "NONE")) return [];
  return APPROVAL_ROLES[policy].filter(
    (role) => !rows.some((row) => row.party === "BUYER" && row.role === role),
  );
}

/**
 * Whether a member of `party` may carry out a milestone: one whose documents belong to the other
 * party is that party's work (a delivery is the supplier's, BR-A06; the service needs someone of
 * the documents' party on it, 422 EXECUTOR_WRONG_SIDE). Without documents, either party may.
 */
export function canExecute(
  party: Party,
  milestone: { eventTypes?: EventType[] },
  sideOf: SideOf = builtInSide,
): boolean {
  const sides = new Set((milestone.eventTypes ?? []).map(sideOf));
  return sides.size === 0 || sides.has(party);
}

/**
 * What a member of a role does on the contract, worked out from the rules the step already
 * follows, so picking a role ticks their milestones and documents:
 * - the supplier carries out the milestones with the supplier's documents and submits them;
 * - the contract officer (LEGAL_REVIEWER) carries out the buyer's own milestones (the buyer's
 *   documents, or none) and submits the buyer's documents: execution lets no other buyer role do so;
 * - the contract owner, the finance and second approvers approve every milestone that needs
 *   approval when the policy asks for them, and carry out none.
 * Never a milestone carried out and approved by the same member (BR-A07). Only a starting point:
 * the drafter edits it and the service checks it again.
 */
export function dutiesFor(
  role: string | undefined,
  party: Party,
  milestones: {
    sequence: number;
    eventTypes?: EventType[];
    approval?: string;
  }[],
  policy: ApprovalPolicy | undefined,
  sideOf: SideOf = builtInSide,
): Pick<MemberRow, "executes" | "approves" | "eventTypes"> | undefined {
  if (!role || !MEMBER_ROLES[party].includes(role)) return undefined;
  const sidesOf = (m: { eventTypes?: EventType[] }) =>
    new Set((m.eventTypes ?? []).map(sideOf));
  const carries = milestones.filter((m) => {
    if (role === "SUPPLIER") return sidesOf(m).has("SUPPLIER");
    if (role !== "LEGAL_REVIEWER") return false;
    const sides = sidesOf(m);
    return sides.size === 0 || sides.has("BUYER");
  });
  const executes = carries.map((m) => m.sequence);
  const approving = !!policy && APPROVAL_ROLES[policy].includes(role);
  const approves = approving
    ? milestones
        .filter((m) => m.approval !== "NONE" && !executes.includes(m.sequence))
        .map((m) => m.sequence)
    : [];
  const eventTypes = [
    ...new Set(
      carries.flatMap((m) =>
        (m.eventTypes ?? []).filter((event) => sideOf(event) === party),
      ),
    ),
  ];
  return { executes, approves, eventTypes };
}

/** A milestone as step 3 sees it: its documents and whether it waits on approval. */
type DutyMilestone = {
  sequence: number;
  type?: string;
  eventTypes?: EventType[];
  approval?: string;
};

/** Who carries out and who approves a milestone. */
export interface Coverage {
  executors: number[];
  approvers: number[];
  /** The policy asks someone to approve this milestone. */
  needsApproval: boolean;
  /**
   * The roles that approve it, as the service packs them (`approvalRolesOf`), each with the buyer
   * members holding it: they approve by their role even when nobody is picked on the milestone.
   */
  approvingRoles: { role: string; holders: number[] }[];
  /** Nobody carries it out yet (BR-A06). */
  needsExecutor: boolean;
  /**
   * A role that approves it has no buyer member holding it: the milestone could never be approved
   * (the service refuses the draft with APPROVAL_ROLE_MISSING).
   */
  needsApprover: boolean;
  /**
   * The rows approving it by role that also carry it out (BR-A07 by role): allowed while another
   * role, held by someone else, approves it too.
   */
  executingApprovers: number[];
  /**
   * Everyone approving it by role also carries it out: they would sign off their own work alone
   * (the service refuses the draft with SELF_APPROVAL).
   */
  selfApproved: boolean;
  /** Someone carries it out and every role that approves it is held: nothing is missing. */
  complete: boolean;
}

/**
 * The roles that approve a milestone, as the service packs them (`approvalRolesOf`): the policy's,
 * none when its approval is waived; a "Mốc khác" is always approved by a person, the contract owner
 * when the policy names nobody.
 */
export function rolesApproving(
  milestone: { type?: string; approval?: string },
  policy: ApprovalPolicy | undefined,
): string[] {
  const policyRoles = policy ? APPROVAL_ROLES[policy] : [];
  if (milestone.type === CUSTOM_MILESTONE)
    return policyRoles.length ? [...policyRoles] : ["CONTRACT_OWNER"];
  return milestone.approval === "NONE" ? [] : [...policyRoles];
}

/** Step 3 by milestone: the members on it, by row, and whether it is fully staffed. */
export function coverageOf(
  milestone: DutyMilestone,
  rows: MemberRow[],
  policy: ApprovalPolicy | undefined,
): Coverage {
  const on = (list: (row: MemberRow) => number[]) =>
    rows.flatMap((row, index) =>
      row.userId.trim() && list(row).includes(milestone.sequence)
        ? [index]
        : [],
    );
  const executors = on((row) => row.executes);
  const approvers = on((row) => row.approves);
  const roles = rolesApproving(milestone, policy);
  const needsApproval = roles.length > 0;
  const approvingRoles = roles.map((role) => ({
    role,
    holders: rows.flatMap((row, index) =>
      row.userId.trim() && row.party === "BUYER" && row.role === role
        ? [index]
        : [],
    ),
  }));
  const needsExecutor = executors.length === 0;
  const needsApprover = approvingRoles.some((r) => r.holders.length === 0);
  const holders = [...new Set(approvingRoles.flatMap((r) => r.holders))];
  const executingApprovers = holders.filter((i) => executors.includes(i));
  // As the service: a role nobody holds is said first; this waits until every role is held.
  const selfApproved =
    !needsApprover &&
    executingApprovers.length > 0 &&
    holders.every((i) => executors.includes(i));
  return {
    executors,
    approvers,
    needsApproval,
    approvingRoles,
    needsExecutor,
    needsApprover,
    executingApprovers,
    selfApproved,
    complete: !needsExecutor && !needsApprover && !selfApproved,
  };
}

/**
 * The member at `index` carries out the milestone (or no longer does): with it go the documents
 * of their side it asks for, as `dutiesFor` gives them; documents no other milestone of theirs
 * needs leave with it.
 */
export function setExecutor(
  rows: MemberRow[],
  index: number,
  milestone: DutyMilestone,
  on: boolean,
  milestones: DutyMilestone[],
  sideOf: SideOf = builtInSide,
): MemberRow[] {
  return rows.map((row, i) => {
    if (i !== index) return row;
    const executes = on
      ? [...new Set([...row.executes, milestone.sequence])].sort(
          (a, b) => a - b,
        )
      : row.executes.filter((sequence) => sequence !== milestone.sequence);
    const own = (m: DutyMilestone) =>
      (m.eventTypes ?? []).filter((event) => sideOf(event) === row.party);
    const kept = new Set(
      milestones.filter((m) => executes.includes(m.sequence)).flatMap(own),
    );
    const eventTypes = on
      ? [...new Set([...row.eventTypes, ...own(milestone)])]
      : row.eventTypes.filter(
          (event) => kept.has(event) || !own(milestone).includes(event),
        );
    return { ...row, executes, eventTypes };
  });
}

/** The member at `index` approves the milestone (or no longer does). */
export function setApprover(
  rows: MemberRow[],
  index: number,
  sequence: number,
  on: boolean,
): MemberRow[] {
  return rows.map((row, i) =>
    i !== index
      ? row
      : {
          ...row,
          approves: on
            ? [...new Set([...row.approves, sequence])].sort((a, b) => a - b)
            : row.approves.filter((s) => s !== sequence),
        },
  );
}

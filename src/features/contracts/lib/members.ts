import type {
  ApprovalPolicy,
  EventType,
  Member,
  Party,
  Signer,
} from "../types";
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
 * A sample team that passes BR-A06 and BR-A07, for the "fill sample" button, the buyer as contract
 * owner and the supplier as supplier: each milestone is
 * carried out by every party with documents on it (a UAT with an invoice by both; one without
 * documents by the buyer), the buyer approves the milestones only the supplier carries out (never
 * their own), each submits the documents of their side, and both sign, buyer first. Only a suggestion: the drafter edits it and the service checks it again.
 */
export function suggestTeam(
  milestones: {
    sequence: number;
    eventTypes?: EventType[];
    approval?: string;
  }[],
  buyerId: string,
  supplierId: string,
  /** The template's signing order; both parties, buyer first, when the draft has none. */
  signerRoles: string[] = ["CONTRACT_OWNER", "SUPPLIER"],
): { rows: MemberRow[]; signers: Signer[] } {
  const sidesOf = (m: { eventTypes?: EventType[] }) =>
    new Set((m.eventTypes ?? []).map((event) => EVENT_SIDE[event]));
  const by = (party: Party) =>
    milestones.filter((m) => {
      const sides = sidesOf(m);
      return sides.size ? sides.has(party) : party === "BUYER";
    });
  const documents = (party: Party) => [
    ...new Set(
      by(party).flatMap((m) =>
        (m.eventTypes ?? []).filter((event) => EVENT_SIDE[event] === party),
      ),
    ),
  ];
  return {
    rows: [
      {
        userId: buyerId,
        party: "BUYER",
        role: "CONTRACT_OWNER",
        executes: by("BUYER").map((m) => m.sequence),
        approves: by("SUPPLIER")
          .filter((m) => m.approval !== "NONE" && !sidesOf(m).has("BUYER"))
          .map((m) => m.sequence),
        eventTypes: documents("BUYER"),
      },
      {
        userId: supplierId,
        party: "SUPPLIER",
        role: "SUPPLIER",
        executes: by("SUPPLIER").map((m) => m.sequence),
        approves: [],
        eventTypes: documents("SUPPLIER"),
      },
    ],
    // The template's turns: the supplier's by the supplier, the owner's by the buyer; other
    // buyer roles (finance, second approver) are left for the drafter to pick.
    signers: signersForRoles(signerRoles, [], (role) =>
      role === "SUPPLIER"
        ? supplierId
        : role === "CONTRACT_OWNER"
          ? buyerId
          : "",
    ),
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
): boolean {
  const sides = new Set(
    (milestone.eventTypes ?? []).map((event) => EVENT_SIDE[event]),
  );
  return sides.size === 0 || sides.has(party);
}

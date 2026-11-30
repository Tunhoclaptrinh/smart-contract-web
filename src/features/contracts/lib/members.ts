import type { EventType, Member, Party, Signer } from "../types";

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

/** The member list `PUT /contracts/{id}/members` takes; empty rows are left out. */
export function toMembers(rows: MemberRow[]): Member[] {
  return rows
    .filter((row) => row.userId.trim())
    .map((row) => ({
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

/** The signers `PATCH` takes, in order; empty rows are left out. */
export const toSigners = (rows: Signer[]): Signer[] =>
  rows
    .filter((row) => row.userId.trim())
    .map((row) => ({ party: row.party, userId: row.userId.trim() }));

/** Swaps a row with the one above it (signing order). */
export function moveUp<T>(rows: T[], index: number): T[] {
  if (index <= 0 || index >= rows.length) return rows;
  const next = [...rows];
  [next[index - 1], next[index]] = [next[index], next[index - 1]];
  return next;
}

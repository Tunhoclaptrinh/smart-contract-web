import type { Party } from "../../types";

/** States in which the contract runs and execution (TV4) has its own page for it. */
export const RUNNING = new Set(["ACTIVE"]);

/** The names a page shows for the parties and people of one contract. */
export interface Names {
  buyer: string;
  supplier: string;
  /** "You · Nguyễn Văn An" for the signed-in user, the user id for anyone else. */
  who: (userId: string) => string;
  organizationOf: (party: Party) => string;
}

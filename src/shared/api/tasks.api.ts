import type { TaskRow } from "@scw/contracts";
import { getPendingTaskCount, getTaskInbox } from "./domain";

export type PendingTask = TaskRow;
export { getPendingTaskCount };

/** Open actionable work (group MINE) of the signed-in user from execution /tasks. */
export const listPendingTasks = async (): Promise<TaskRow[]> => {
  const rows = await getTaskInbox({ page: 1, limit: 50 });
  return rows.filter((row) => row.group === "MINE");
};

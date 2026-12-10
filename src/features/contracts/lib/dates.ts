import { formatDate } from "@/shared/lib/format";

/**
 * A calendar date of the service (`YYYY-MM-DD`, no time) in the user's format. `new Date(iso)`
 * would read it as UTC midnight and show the day before west of UTC, so it is built as a local date.
 */
export function formatDay(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return value;
  const [, year, month, day] = match;
  return formatDate(new Date(Number(year), Number(month) - 1, Number(day)));
}

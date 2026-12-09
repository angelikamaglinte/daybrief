import { addDays, addMonths } from "./time";

export const REPEATS = ["none", "weekly", "biweekly", "monthly"] as const;
export type Repeat = (typeof REPEATS)[number];

export function nextDue(due: string, repeat: Repeat) {
  if (repeat === "weekly") return addDays(due, 7);
  if (repeat === "biweekly") return addDays(due, 14);
  if (repeat === "monthly") return addMonths(due, 1);
  return due;
}

/** Next due date after completing a repeating task: always strictly after today. */
export function advanceRepeating(due: string | null, repeat: Repeat, today: string) {
  if (repeat === "none") return due;
  let d = nextDue(due ?? today, repeat);
  while (d <= today) d = nextDue(d, repeat);
  return d;
}

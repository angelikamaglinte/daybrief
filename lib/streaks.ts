import { addDays, dow } from "./time";

export const HABIT_KINDS = ["manual", "applications", "visits"] as const;
export type HabitKind = (typeof HABIT_KINDS)[number];

/** The habits a new account starts with. You can delete or add your own. */
export const DEFAULT_HABITS: { name: string; kind: HabitKind; restWeekends?: boolean }[] = [
  { name: "Coding", kind: "manual" },
  { name: "Learning Java", kind: "manual" },
  { name: "DSA practice", kind: "manual" },
  { name: "French", kind: "manual" },
  { name: "Job applications", kind: "applications", restWeekends: true },
  { name: "Opened DayBrief", kind: "visits" },
];

export type Streak = { current: number; best: number; doneToday: boolean; total: number };

const weekend = (d: string) => dow(d) === 0 || dow(d) === 6;

/**
 * Days in a row a habit was done. Today not done yet doesn't break it (you still have today).
 * With restWeekends, a Saturday or Sunday without it is skipped instead of breaking the streak,
 * and one with it still counts.
 */
export function streakOf(days: Iterable<string>, today: string, restWeekends = false): Streak {
  const done = new Set([...days].filter((d) => d <= today));
  const rest = (d: string) => restWeekends && weekend(d) && !done.has(d);

  let current = 0;
  let d = done.has(today) ? today : addDays(today, -1);
  for (;;) {
    if (done.has(d)) current++;
    else if (!rest(d)) break;
    d = addDays(d, -1);
  }

  let best = 0;
  let run = 0;
  const sorted = [...done].sort();
  if (sorted.length) {
    for (let day = sorted[0]; day <= today; day = addDays(day, 1)) {
      if (done.has(day)) best = Math.max(best, ++run);
      else if (!rest(day) && day !== today) run = 0;
    }
  }
  return { current, best: Math.max(best, current), doneToday: done.has(today), total: done.size };
}

/** The last n days, oldest first, with whether each was done. */
export function lastDays(days: Iterable<string>, today: string, n = 7) {
  const done = new Set(days);
  return Array.from({ length: n }, (_, i) => {
    const day = addDays(today, i - n + 1);
    return { day, done: done.has(day) };
  });
}

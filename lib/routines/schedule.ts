// When routines run. Pure, so it can be tested without a database.

export const KINDS = ["jobSearch", "adminReview", "careerCheckin"] as const;
export type Kind = (typeof KINDS)[number];

export const ROUTINE_INFO: Record<Kind, { name: string; blurb: string; days: number[]; time: string; needsGoogle: boolean }> = {
  jobSearch: { name: "Daily job search", blurb: "New postings that fit your search profile", days: [1, 2, 3, 4, 5, 6], time: "08:00", needsGoogle: false },
  adminReview: { name: "Weekly admin review", blurb: "Sorts the week's Gmail and lists what's still waiting on you", days: [6, 0, 1], time: "08:00", needsGoogle: true },
  careerCheckin: { name: "Sunday career check-in", blurb: "Weekly goal, follow-ups and priorities from your Jobs data", days: [0], time: "13:00", needsGoogle: false },
};

export const DAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];
export const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function parseDays(s: string): number[] {
  return [...new Set(s.split(",").map((d) => Number(d)).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort();
}

export type Schedulable = { enabled: boolean; days: string; time: string; lastRunOn: string | null };

/**
 * Due when it's enabled, today is one of its days, its time has passed and it hasn't run today.
 * A run that was missed (DayBrief was asleep) still happens later that day.
 */
export function isDue(r: Schedulable, today: string, weekday: number, clock: string) {
  return r.enabled && parseDays(r.days).includes(weekday) && clock >= r.time && r.lastRunOn !== today;
}

/** "Mon–Sat", "Sat, Sun, Mon", "Every day" */
export function describeDays(days: number[]) {
  const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  if (days.length === 7) return "Every day";
  const mondayFirst = [...days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  const idx = mondayFirst.map((d) => (d + 6) % 7);
  const run = idx.length > 2 && idx.every((v, i) => i === 0 || v === idx[i - 1] + 1);
  return run ? `${names[mondayFirst[0]]}–${names[mondayFirst[mondayFirst.length - 1]]}` : mondayFirst.map((d) => names[d]).join(", ");
}

export function fmtClock(t: string) {
  const [h, m] = t.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

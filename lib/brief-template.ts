// Builds a plain-language brief from the same facts the AI gets. Used in the demo
// (so it never spends API credits) and as a fallback without a Groq key.
export type BriefFacts = {
  period: "morning" | "afternoon" | "evening";
  schedule: { time: string; title: string; interview: boolean }[];
  emailsNeedingReply: { from: string; subject: string }[] | "unavailable";
  overdueTasks: string[];
  dueTasks: string[];
  doneToday: string[];
  jobSearch: { appliedToday: number; appliedThisWeek: number; weeklyGoal: number };
  keyDates: { label: string; daysLeft: number }[];
};

const list = (xs: string[]) => (xs.length <= 2 ? xs.join(" and ") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

export function templateBrief(f: BriefFacts): string {
  const lines: string[] = [];
  const interview = f.schedule.find((e) => e.interview);
  const when = f.period === "evening" ? "tomorrow" : "today";
  if (interview) lines.push(`Big one first: ${interview.title} is at ${interview.time} ${when}.`);
  else if (f.overdueTasks.length) lines.push(`First up: ${f.overdueTasks[0]} is overdue.`);
  else lines.push(f.period === "evening" ? "Nice work today. Here's what's next." : "A calm one. Here's your day.");

  if (Array.isArray(f.emailsNeedingReply) && f.emailsNeedingReply.length) {
    lines.push(`- Reply to ${list(f.emailsNeedingReply.slice(0, 3).map((m) => m.from))}${f.emailsNeedingReply.length > 3 ? ` and ${f.emailsNeedingReply.length - 3} more` : ""}.`);
  }
  const others = f.schedule.filter((e) => e !== interview).slice(0, 4);
  if (others.length) lines.push(`- Calendar ${when}: ${list(others.map((e) => `${e.title} at ${e.time}`))}.`);
  const due = [...f.overdueTasks.map((t) => `${t} (overdue)`), ...f.dueTasks];
  if (due.length) lines.push(`- Due: ${list(due.slice(0, 3))}.`);
  if (f.period === "evening" && f.doneToday.length) lines.push(`- Done today: ${list(f.doneToday.slice(0, 3))}.`);
  const { appliedThisWeek: n, weeklyGoal: goal } = f.jobSearch;
  lines.push(n >= goal ? `- Job search: ${n} applications this week. Goal reached!` : `- Job search: ${n} of ${goal} applications this week. ${goal - n} more to reach your goal.`);
  const soon = f.keyDates.filter((k) => k.daysLeft <= 90);
  if (soon.length) lines.push(`- Heads up: ${list(soon.map((k) => `${k.label} in ${k.daysLeft} days`))}.`);
  return lines.join("\n");
}

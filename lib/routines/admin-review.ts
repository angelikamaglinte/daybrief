import "server-only";
import { db } from "../db";
import { gfetch } from "../google";
import { parseGmailMessage } from "../google-parse";
import { groqChat, groqEnabled } from "../groq";
import { TZ, addDays, dow, startOfDay, todayStr } from "../time";
import { categorize, countCategories, fallbackItem, taskCategoryFor, waitingCandidates, type ReviewMail, type WaitingItem } from "./review";

// Weekend: sort the week's Gmail and list what's still waiting on you.
// Monday: the same, plus what's due and on the calendar this week.

const gmail = "https://gmail.googleapis.com/gmail/v1/users/me";
const MAX_MAIL = 300;

async function inBatches<T, R>(items: T[], size: number, fn: (t: T) => Promise<R>) {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += size) out.push(...(await Promise.all(items.slice(i, i + size).map(fn))));
  return out;
}

export type ReviewData = {
  mode: "weekend" | "monday";
  from: string; to: string; total: number;
  categories: { name: string; count: number }[];
  waiting: WaitingItem[];
  week?: { tasks: { title: string; due: string | null }[]; events: { title: string; start: string }[] };
};

async function listMail(token: string, q: string) {
  const ids: string[] = [];
  let page: string | undefined;
  do {
    const j = await gfetch(token, `${gmail}/messages?${new URLSearchParams({ q, maxResults: "100", ...(page ? { pageToken: page } : {}) })}`);
    ids.push(...((j.messages ?? []) as { id: string }[]).map((m) => m.id));
    page = j.nextPageToken;
  } while (page && ids.length < MAX_MAIL);
  const head = "format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=List-Unsubscribe&metadataHeaders=List-Id&metadataHeaders=Precedence";
  const msgs = await inBatches(ids.slice(0, MAX_MAIL), 10, (id) => gfetch(token, `${gmail}/messages/${id}?${head}`).catch(() => null));
  return msgs.filter(Boolean).map((m) => ({ ...parseGmailMessage(m), labels: (m.labelIds ?? []) as string[] }));
}

/** True when you sent the last message in the thread. */
async function youRepliedLast(token: string, threadId: string, me: string) {
  try {
    const t = await gfetch(token, `${gmail}/threads/${threadId}?format=metadata&metadataHeaders=From`);
    const last = (t.messages ?? []).at(-1);
    return !!last && ((last.labelIds ?? []).includes("SENT") || parseGmailMessage(last).from.toLowerCase() === me.toLowerCase());
  } catch {
    return false;
  }
}

async function aiItems(cands: ReviewMail[], today: string): Promise<WaitingItem[] | null> {
  if (!groqEnabled() || !cands.length) return null;
  try {
    const out = await groqChat(
      "You sort someone's email. For each email decide whether it needs an action from them (reply, pay, book, upload, sign, confirm). Skip ones that are only information. For those that need action, write a short task starting with a verb, at most 10 words, without personal details beyond a first name or company. Reply as JSON: {\"items\":[{\"id\":\"\",\"task\":\"\"}]}",
      JSON.stringify(cands.map((m) => ({ id: m.threadId, from: m.fromName, subject: m.subject, snippet: m.snippet.slice(0, 200) }))),
      true
    );
    const parsed = JSON.parse(out) as { items?: { id?: string; task?: string }[] };
    const byId = new Map(cands.map((m) => [m.threadId, m]));
    return (parsed.items ?? [])
      .filter((i) => i.id && i.task && byId.has(i.id))
      .map((i) => ({ ...fallbackItem(byId.get(i.id!)!, today), title: String(i.task).slice(0, 140) }));
  } catch {
    return null;
  }
}

export async function runAdminReview(ownerId: string, token: string): Promise<{ data: ReviewData; summary: string }> {
  const today = todayStr();
  const monday = dow(today) === 1;
  const from = addDays(today, -7);
  const mails = await listMail(token, `after:${Math.floor(new Date(startOfDay(from)).getTime() / 1000)} -in:chats -in:sent -in:spam -in:trash`);

  const cands = waitingCandidates(mails, ownerId).slice(0, 25);
  const open: ReviewMail[] = [];
  for (const m of cands) if (!(await youRepliedLast(token, m.threadId, ownerId))) open.push(m);
  const waiting = (await aiItems(open, today)) ?? open.slice(0, 12).map((m) => fallbackItem(m, today));

  const data: ReviewData = { mode: monday ? "monday" : "weekend", from, to: today, total: mails.length, categories: countCategories(mails), waiting: waiting.slice(0, 12) };

  if (monday) {
    const end = addDays(today, 6);
    const tasks = await db.task.findMany({ where: { ownerId, done: false, due: { lte: end } }, orderBy: { due: "asc" }, take: 10, select: { title: true, due: true } });
    let events: { title: string; start: string }[] = [];
    try {
      const q = new URLSearchParams({ timeMin: startOfDay(today), timeMax: startOfDay(addDays(today, 7)), singleEvents: "true", orderBy: "startTime", maxResults: "20", timeZone: TZ });
      const j = await gfetch(token, `https://www.googleapis.com/calendar/v3/calendars/primary/events?${q}`);
      events = ((j.items ?? []) as { summary?: string; start?: { dateTime?: string; date?: string } }[]).map((e) => ({ title: e.summary ?? "(No title)", start: e.start?.dateTime ?? e.start?.date ?? "" }));
    } catch {}
    data.week = { tasks, events };
  }

  const summary = `${mails.length} emails, ${data.waiting.length} waiting on you`;
  return { data, summary };
}

export { categorize, taskCategoryFor };

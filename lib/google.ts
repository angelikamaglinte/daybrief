import { TZ, startOfDay, todayStr } from "./time";

export type CalEvent = {
  id: string; title: string; start: string; end: string; day: string;
  allDay: boolean; location?: string; link?: string; meet?: string; interview: boolean;
};
export type Mail = {
  id: string; threadId: string; from: string; fromName: string; subject: string;
  snippet: string; date: string; unread: boolean; link: string;
};
export type Result<T> = { ok: true; data: T } | { ok: false; error: string };

const INTERVIEW = /\b(interview|screening|phone screen|recruiter|hiring manager|technical round|panel|assessment|culture fit|offer call)\b/i;

async function gfetch(token: string, url: string) {
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
  if (res.status === 401) throw new Error("Google sign-in expired. Sign out and back in.");
  if (res.status === 403) throw new Error("Google refused access. Check the API is enabled and the scope was granted.");
  if (!res.ok) throw new Error(`Google returned ${res.status}`);
  return res.json();
}

export async function calendarEvents(token: string | undefined, fromDay: string, toDayExclusive: string): Promise<Result<CalEvent[]>> {
  if (!token) return { ok: false, error: "Not connected to Google." };
  try {
    const q = new URLSearchParams({
      timeMin: startOfDay(fromDay), timeMax: startOfDay(toDayExclusive),
      singleEvents: "true", orderBy: "startTime", maxResults: "250", timeZone: TZ,
    });
    const j = await gfetch(token, `https://www.googleapis.com/calendar/v3/calendars/primary/events?${q}`);
    const items = (j.items ?? []) as any[];
    const data = items
      .filter((e) => e.status !== "cancelled")
      .map((e) => {
        const allDay = !e.start?.dateTime;
        const start = e.start?.dateTime ?? e.start?.date;
        const end = e.end?.dateTime ?? e.end?.date;
        const title = e.summary ?? "(No title)";
        return {
          id: e.id, title, start, end, allDay,
          day: allDay ? start : todayStr(new Date(start)),
          location: e.location,
          link: e.htmlLink,
          meet: e.hangoutLink,
          interview: INTERVIEW.test(`${title} ${e.description ?? ""}`),
        } as CalEvent;
      });
    return { ok: true, data };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

function header(h: any[], name: string) {
  return h.find((x) => x.name?.toLowerCase() === name.toLowerCase())?.value ?? "";
}

export async function gmailSearch(token: string | undefined, query: string, max = 15): Promise<Result<Mail[]>> {
  if (!token) return { ok: false, error: "Not connected to Google." };
  try {
    const list = await gfetch(token, `https://gmail.googleapis.com/gmail/v1/users/me/messages?${new URLSearchParams({ q: query, maxResults: String(max) })}`);
    const ids = ((list.messages ?? []) as any[]).map((m) => m.id as string);
    const msgs = await Promise.all(
      ids.map((id) =>
        gfetch(token, `https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`)
      )
    );
    const data = msgs.map((m: any) => {
      const h = m.payload?.headers ?? [];
      const from = header(h, "From");
      const nm = from.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>/);
      return {
        id: m.id, threadId: m.threadId,
        from: nm ? nm[2] : from,
        fromName: (nm ? nm[1] : from).trim() || from,
        subject: header(h, "Subject") || "(No subject)",
        snippet: decode(m.snippet ?? ""),
        date: new Date(Number(m.internalDate)).toISOString(),
        unread: (m.labelIds ?? []).includes("UNREAD"),
        link: `https://mail.google.com/mail/u/0/#all/${m.threadId}`,
      } as Mail;
    });
    return { ok: true, data };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

function decode(s: string) {
  return s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
}

const AUTOMATED = /(no-?reply|do-?not-?reply|notifications?@|mailer|newsletter|alerts?@|jobalert|marketing|news@|updates@)/i;

// Unread, real-person mail from the last 3 days that isn't promotions/social/updates.
export const NEEDS_ATTENTION_QUERY =
  "in:inbox is:unread newer_than:3d -category:promotions -category:social -category:updates -category:forums";

export function needsAttention(mails: Mail[]) {
  return mails.filter((m) => !AUTOMATED.test(m.from));
}

// Confirmation emails that usually mean "you applied".
export const APPLICATION_QUERY =
  'newer_than:14d -from:jobalert ("thank you for applying" OR "thanks for applying" OR "application received" OR "received your application" OR "your application to" OR "your application for" OR "application has been submitted")';

export function guessApplication(m: Mail) {
  const company = m.fromName
    .replace(/\b(careers?|recruiting|talent( acquisition)?|hiring( team)?|jobs?|hr|team|via .*|@.*|workday|greenhouse|lever)\b/gi, "")
    .replace(/[|,-]+$/g, "")
    .trim();
  const r = m.subject.match(/(?:for|to)\s+(?:the\s+)?(.+?)(?:\s+(?:position|role|job|opening)|\s+at\s+|\s*[-|(]|$)/i);
  return { company: company || m.fromName, role: r ? r[1].trim() : "" };
}

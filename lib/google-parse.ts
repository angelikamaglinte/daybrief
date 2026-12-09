// Pure parsing helpers (no server imports) so they can be unit-tested.
import { todayStr } from "./time";

export type CalEvent = {
  id: string; title: string; start: string; end: string; day: string;
  allDay: boolean; location?: string; link?: string; meet?: string; interview: boolean;
};
export type Mail = {
  id: string; threadId: string; from: string; fromName: string; subject: string;
  snippet: string; date: string; unread: boolean; link: string;
  /** Sent by a mailing list or bulk sender (List-Unsubscribe, List-Id or Precedence: bulk). */
  bulk?: boolean;
};

const INTERVIEW = /\b(interview|screening|phone screen|recruiter|hiring manager|technical round|panel|assessment|culture fit|offer call)\b/i;

// Time blocked to get ready for interviews is not an interview.
const PREP = /\b(prep\w*|practi[cs]e|mock|study)\b/i;

export function isInterview(title: string, description = "") {
  if (PREP.test(title)) return false;
  return INTERVIEW.test(`${title} ${description}`);
}

type GCalItem = {
  id: string; status?: string; summary?: string; description?: string; location?: string;
  htmlLink?: string; hangoutLink?: string;
  start?: { dateTime?: string; date?: string }; end?: { dateTime?: string; date?: string };
};

export function parseCalendarItems(items: GCalItem[]): CalEvent[] {
  return items
    .filter((e) => e.status !== "cancelled")
    .map((e) => {
      const allDay = !e.start?.dateTime;
      const start = (e.start?.dateTime ?? e.start?.date)!;
      const end = (e.end?.dateTime ?? e.end?.date ?? start)!;
      const title = e.summary ?? "(No title)";
      return {
        id: e.id, title, start, end, allDay,
        day: allDay ? start : todayStr(new Date(start)),
        location: e.location,
        link: e.htmlLink?.startsWith("https://") ? e.htmlLink : undefined,
        meet: e.hangoutLink?.startsWith("https://") ? e.hangoutLink : undefined,
        interview: isInterview(title, e.description ?? ""),
      };
    });
}

type GHeader = { name?: string; value?: string };
type GMessage = { id: string; threadId: string; snippet?: string; internalDate?: string; labelIds?: string[]; payload?: { headers?: GHeader[] } };

function header(h: GHeader[], name: string) {
  return h.find((x) => x.name?.toLowerCase() === name.toLowerCase())?.value ?? "";
}

function decode(s: string) {
  return s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}

export function parseFrom(from: string) {
  const m = from.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>/);
  return m ? { name: m[1].trim() || m[2], email: m[2] } : { name: from.trim(), email: from.trim() };
}

export function parseGmailMessage(m: GMessage): Mail {
  const h = m.payload?.headers ?? [];
  const f = parseFrom(header(h, "From"));
  return {
    id: m.id,
    threadId: m.threadId,
    from: f.email,
    fromName: f.name,
    subject: header(h, "Subject") || "(No subject)",
    snippet: decode(m.snippet ?? ""),
    date: new Date(Number(m.internalDate ?? Date.now())).toISOString(),
    unread: (m.labelIds ?? []).includes("UNREAD"),
    link: `https://mail.google.com/mail/u/0/#all/${m.threadId}`,
    bulk: Boolean(header(h, "List-Unsubscribe") || header(h, "List-Id")) || /^(bulk|list|junk)$/i.test(header(h, "Precedence").trim()),
  };
}

const AUTOMATED = /(no-?reply|do-?not-?reply|notifications?@|mailer|newsletter|alerts?@|jobalert|marketing|news@|updates@)/i;

/** Keep mail from real people; drop automated senders and newsletters or promos. */
export function needsAttention(mails: Mail[]) {
  return mails.filter((m) => !m.bulk && !AUTOMATED.test(m.from));
}

const ROLE_RE = /(?:application|applying|applied)?\s*(?:for|to)\s+(?:the\s+)?(.+?)(?:\s+(?:position|role|job|opening)\b|\s+at\s+|\s*[-|(.!]|$)/i;

function roleFrom(text: string, company: string) {
  const colon = text.match(/application\s+(?:received|submitted|confirmation)\s*[:\-–]\s*(.+?)(?:\s+[-–|]\s+|$)/i);
  if (colon) return colon[1].trim();
  const m = text.match(ROLE_RE);
  if (!m) return "";
  const role = m[1].replace(/^applying\s+(?:to|for)\s+/i, "").trim();
  if (!role || /^(applying|apply|us|our team|join)/i.test(role)) return "";
  if (role.toLowerCase() === company.toLowerCase()) return "";
  return role;
}

/** Best guess of company and role from an application-confirmation email (subject first, then snippet). */
export function guessApplication(m: Pick<Mail, "fromName" | "subject"> & { snippet?: string }) {
  const company = m.fromName
    .replace(/\b(careers?|recruiting|talent( acquisition)?|hiring( team)?|jobs?|hr|team|workday|greenhouse|lever)\b/gi, "")
    .replace(/\bvia\b.*$/i, "")
    .replace(/[\s|,-]+$/g, "")
    .replace(/\s{2,}/g, " ")
    .trim() || m.fromName;
  const fromSubject = roleFrom(m.subject.replace(/^thank(s| you) for applying (to|for)\s+/i, (x) => (/for\s+$/i.test(x) ? "for " : "")), company);
  return { company, role: fromSubject || roleFrom(m.snippet ?? "", company) };
}

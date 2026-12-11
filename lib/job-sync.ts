import "server-only";
import type { JobApplication } from "@prisma/client";
import { db, getSetting, setSetting } from "./db";
import { gfetch } from "./google";
import { getGoogleAccessToken } from "./google-token";
import { groqChat, groqEnabled } from "./groq";
import { addDays, todayStr } from "./time";
import {
  ATS_DOMAINS, BOARDS, JOB_MAIL_QUERY, classify, companyFromSender, domainOf, nextStatus, parseJobMail, sameCompany,
  type JobMail, type MailKind,
} from "./job-mail";
import { parseFrom } from "./google-parse";

// Reads job emails from Gmail into applications, a batch at a time so each request
// stays short. The first run looks back 6 months; later runs only read new mail.

const STATE_KEY = "jobSync";
const BATCH = 25;
const MIN_GAP_MS = 10 * 60 * 1000; // don't re-list Gmail more often than this unless asked
const AI_PER_BATCH = 8;

// A listing reads at most LIST_CAP emails (newest first). When there are more, the rest
// are read by further listings with before:<oldest seen>, until the 6 months are covered.
const LIST_CAP = Number(process.env.JOB_SYNC_LIST_CAP) || 1500;
type State = {
  pending: string[]; total: number; startedAt: number; cursor: number | null; lastAt: number | null;
  runStart?: number; more?: boolean; nextBefore?: number | null; before?: number | null; version?: number;
};

// Bump when the email reader gets a fix that should be applied to mail already read.
// 2: Indeed confirmations were saved under the company "Indeed Apply", and merged together.
// 3: two confirmations from one platform for the same job (Workable sends the company's and its own) were saved twice.
const READER_VERSION = 3;
const BOARD_AS_COMPANY = /^(indeed|linkedin|glassdoor|ziprecruiter|job bank)( apply| jobs?)?$/i;

/**
 * Undo what an older reader got wrong: remove the applications it saved under a job board's
 * name (unless you set their status yourself) and forget their emails, so they're read again.
 */
async function repair(ownerId: string, state: State) {
  const bad = (await db.jobApplication.findMany({ where: { ownerId, statusLocked: false }, select: { id: true, company: true } }))
    .filter((a) => BOARD_AS_COMPANY.test(a.company.trim()))
    .map((a) => a.id);
  if (bad.length) {
    await db.applicationEmail.deleteMany({ where: { ownerId, applicationId: { in: bad } } });
    await db.jobApplication.deleteMany({ where: { ownerId, id: { in: bad } } });
    // List the whole 6 months again; emails already read are skipped, so only these are re-read.
    Object.assign(state, { pending: [], total: 0, cursor: null, more: false, before: null, nextBefore: null, lastAt: null });
  }
  await mergeSameJob(ownerId);
  state.version = READER_VERSION;
  await setSetting(ownerId, STATE_KEY, JSON.stringify(state));
}

/**
 * Merge applications saved twice for the same job: same company, same title, same day.
 * Keeps the one whose status you set yourself, or else the one further along, and moves the emails to it.
 */
const STATUS_ORDER = ["No response", "Applied", "Rejected", "Screening", "Interview", "Offer"];

async function mergeSameJob(ownerId: string) {
  const apps = await db.jobApplication.findMany({ where: { ownerId }, orderBy: { createdAt: "asc" } });
  const rank = (a: JobApplication) => (a.statusLocked ? 100 : 0) + Math.max(0, STATUS_ORDER.indexOf(a.status));
  const gone = new Set<string>();
  for (const a of apps) {
    if (gone.has(a.id)) continue;
    const twins = apps.filter((b) => b.id !== a.id && !gone.has(b.id) && sameJob(a, b.company, b.role, b.appliedOn));
    if (!twins.length) continue;
    const group = [a, ...twins];
    const keep = group.reduce((best, x) => (rank(x) > rank(best) ? x : best), a);
    for (const x of group) {
      if (x.id === keep.id) continue;
      await db.applicationEmail.updateMany({ where: { ownerId, applicationId: x.id }, data: { applicationId: keep.id } });
      await db.jobApplication.delete({ where: { id: x.id } });
      gone.add(x.id);
    }
  }
}
export type SyncResult = { ok: true; done: boolean; remaining: number; total: number; added: number; updated: number; lastAt: number | null } | { ok: false; error: string };

async function loadState(ownerId: string): Promise<State> {
  let s: State;
  try {
    s = { pending: [], total: 0, startedAt: 0, cursor: null, lastAt: null, ...JSON.parse(await getSetting(ownerId, STATE_KEY, "{}")) };
  } catch {
    s = { pending: [], total: 0, startedAt: 0, cursor: null, lastAt: null };
  }
  // Runs started before the cap was handled stopped at the cap: mark them to read further back.
  if (s.more === undefined) s.more = s.total >= LIST_CAP - 10;
  return s;
}

export async function lastSyncedAt(ownerId: string) {
  return (await loadState(ownerId)).lastAt;
}

const gmail = "https://gmail.googleapis.com/gmail/v1/users/me/messages";

async function listIds(token: string, q: string) {
  const ids: string[] = [];
  let page: string | undefined;
  do {
    const p = new URLSearchParams({ q, maxResults: "500", ...(page ? { pageToken: page } : {}) });
    const j = await gfetch(token, `${gmail}?${p}`);
    ids.push(...((j.messages ?? []) as { id: string }[]).map((m) => m.id));
    page = j.nextPageToken;
  } while (page && ids.length < LIST_CAP);
  return { ids, more: !!page };
}

type GPart = { mimeType?: string; body?: { data?: string }; parts?: GPart[] };
type GMsg = { id: string; threadId: string; snippet?: string; internalDate?: string; payload?: GPart & { headers?: { name: string; value: string }[] } };

function partOf(p: GPart | undefined, type: string): string {
  if (!p) return "";
  if (p.mimeType === type && p.body?.data) return Buffer.from(p.body.data, "base64url").toString("utf8");
  for (const c of p.parts ?? []) { const t = partOf(c, type); if (t) return t; }
  return "";
}

const htmlToText = (h: string) =>
  h.replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, " ").replace(/<br\s*\/?>|<\/(p|div|tr|td|li|h\d|table)>/gi, "\n")
    .replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&rsquo;/g, "’").replace(/&quot;/g, '"')
    .replace(/[\u200b-\u200f\u00ad\u034f]/g, "").replace(/[ \t]+/g, " ").replace(/ *\n[ \n]*/g, "\n");

/**
 * The email's text. Both parts are kept: some senders (Indeed) put the employer's name
 * only in the HTML part, and leave the plain-text part almost empty.
 */
function bodyText(p: GPart | undefined): string {
  const plain = partOf(p, "text/plain").trim();
  const html = partOf(p, "text/html");
  const fromHtml = html ? htmlToText(html).trim() : "";
  return [plain, fromHtml].filter(Boolean).join("\n\n");
}

function toJobMail(m: GMsg, full = false): JobMail {
  const h = m.payload?.headers ?? [];
  const get = (n: string) => h.find((x) => x.name.toLowerCase() === n.toLowerCase())?.value ?? "";
  const f = parseFrom(get("From"));
  const text = full ? bodyText(m.payload).replace(/\n{3,}/g, "\n\n").slice(0, 4000) : (m.snippet ?? "").replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/&quot;/g, '"');
  return {
    id: m.id, threadId: m.threadId, from: f.email.toLowerCase(), fromName: f.name === f.email ? "" : f.name,
    subject: get("Subject"), text, date: new Date(Number(m.internalDate ?? Date.now())).toISOString(),
  };
}

const fetchMsg = (token: string, id: string, full: boolean) =>
  gfetch(token, `${gmail}/${id}?${full ? "format=full" : "format=metadata&metadataHeaders=From&metadataHeaders=Subject"}`) as Promise<GMsg>;

async function inBatches<T, R>(items: T[], size: number, fn: (t: T) => Promise<R>) {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += size) out.push(...(await Promise.all(items.slice(i, i + size).map(fn))));
  return out;
}

/** Ask Groq for company and role when the built-in readers couldn't find them. */
async function aiRead(m: JobMail): Promise<{ isApplication: boolean; company: string; role: string } | null> {
  try {
    const raw = await groqChat(
      "You read job-application emails. Reply with JSON only: {\"isApplication\": boolean, \"company\": string, \"role\": string}. " +
        "isApplication is true only when the email confirms that the reader submitted a job application. company is the hiring company (never LinkedIn, Indeed or Glassdoor unless they are hiring). role is the job title. Use \"\" when unknown.",
      `From: ${m.fromName} <${m.from}>\nSubject: ${m.subject}\n\n${m.text.slice(0, 900)}`,
      true
    );
    const j = JSON.parse(raw);
    return { isApplication: !!j.isApplication, company: String(j.company ?? "").slice(0, 120).trim(), role: String(j.role ?? "").slice(0, 160).trim() };
  } catch {
    return null;
  }
}

const normRole = (r: string) => r.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** The same job: same company, the same known title, the same day. You can't apply to one job twice. */
export function sameJob(a: Pick<JobApplication, "company" | "role" | "appliedOn">, company: string, role: string, day: string) {
  const r = normRole(role);
  return !!r && !r.startsWith("unknown") && a.appliedOn === day && normRole(a.role) === r && sameCompany(a.company, company);
}

const similarRole = (a: string, b: string) => {
  const x = a.toLowerCase().trim(), y = b.toLowerCase().trim();
  return !x || !y || x.startsWith("unknown") || y.startsWith("unknown") || x === y || x.includes(y) || y.includes(x);
};

const isAts = (from: string) => { const d = domainOf(from); return ATS_DOMAINS.some((a) => d === a || d.endsWith(`.${a}`)); };

/** One step of the sync: list new mail if needed, then read up to BATCH emails. Call again until done. */
export async function syncStep(ownerId: string, force: boolean, bgToken?: string): Promise<SyncResult> {
  const token = bgToken ?? (await getGoogleAccessToken());
  if (!token) return { ok: false, error: "Not connected to Google. Sign out and sign in again." };
  const state = await loadState(ownerId);
  let added = 0, updated = 0;

  try {
    if ((state.version ?? 1) < READER_VERSION) await repair(ownerId, state);
    if (!state.pending.length && state.more) {
      // The last listing stopped at the cap: continue from the oldest email it reached.
      state.before = state.nextBefore ?? (await oldestReadSec(ownerId));
      state.more = false;
      state.nextBefore = null;
    }
    if (!state.pending.length) {
      const backfill = !!state.before;
      if (!backfill && !force && state.lastAt && Date.now() - state.lastAt < MIN_GAP_MS) return { ok: true, done: true, remaining: 0, total: 0, added, updated, lastAt: state.lastAt };
      // Overlap a day with the last run; emails already read are skipped.
      const range = backfill ? `newer_than:180d before:${state.before}` : state.cursor ? `after:${state.cursor - 86400}` : "newer_than:180d";
      const { ids, more } = await listIds(token, `${JOB_MAIL_QUERY} ${range}`);
      if (!backfill) state.runStart = Math.floor(Date.now() / 1000);
      state.more = more;
      if (more) {
        const last = await fetchMsg(token, ids[ids.length - 1], false).catch(() => null);
        state.nextBefore = last?.internalDate ? Math.floor(Number(last.internalDate) / 1000) + 1 : null;
      }
      const seen = new Set((await db.applicationEmail.findMany({ where: { ownerId, gmailId: { in: ids } }, select: { gmailId: true } })).map((e) => e.gmailId));
      state.pending = ids.filter((id) => !seen.has(id)).reverse(); // oldest first, so confirmations come before replies
      state.total = state.pending.length;
      state.startedAt = Math.floor(Date.now() / 1000);
    }

    const batch = state.pending.slice(0, BATCH);
    const apps: JobApplication[] = await db.jobApplication.findMany({ where: { ownerId } });
    let aiLeft = groqEnabled() ? AI_PER_BATCH : 0;

    const metas = await inBatches(batch, 8, (id) => fetchMsg(token, id, false).catch(() => null));
    for (const meta of metas) {
      if (!meta) continue;
      let m = toJobMail(meta);
      let kind: MailKind = classify(m);
      let p = parseJobMail(m);
      // Read the whole email when the snippet isn't enough.
      if ((kind !== "other" && !p.confident) || (kind === "other" && isAts(m.from) && !BOARDS.has(p.platform))) {
        const full = await fetchMsg(token, m.id, true).catch(() => null);
        if (full) {
          const withBody = toJobMail(full, true);
          if (withBody.text) { m = withBody; kind = classify(m); p = parseJobMail(m); }
        }
      }
      const date = todayStr(new Date(m.date));
      let applicationId: string | null = null;

      if (kind === "applied") {
        if (!p.confident && aiLeft > 0) {
          aiLeft--;
          const ai = await aiRead(m);
          if (ai && !ai.isApplication) kind = "other";
          else if (ai) p = { ...p, company: p.company || ai.company, role: p.role || ai.role, confident: !!(p.company || ai.company) && !!(p.role || ai.role) };
        }
      }

      if (kind === "applied") {
        // The same application often sends two emails (LinkedIn, then the company's own system).
        // Two confirmations from the same platform are two applications, unless they share a thread
        // or are for the very same job on the same day (Workable sends the company's email and its own copy).
        const dup = apps.find((a) =>
          sameCompany(a.company, p.company) && similarRole(a.role, p.role) && Math.abs(daysBetween(a.appliedOn, date)) <= 3 &&
          (a.source !== p.platform || a.threadId === m.threadId || sameJob(a, p.company, p.role, date)));
        if (dup) {
          applicationId = dup.id;
          const data: Partial<JobApplication> = {};
          if (p.role && /^unknown/i.test(dup.role)) data.role = p.role;
          if (BOARDS.has(p.platform) && !BOARDS.has(dup.source)) data.source = p.platform; // you applied through the board
          if (dup.needsCheck && p.confident) data.needsCheck = false;
          if (Object.keys(data).length) { await db.jobApplication.update({ where: { id: dup.id }, data }); Object.assign(dup, data); updated++; }
        } else if (p.company || p.role) {
          try {
            const a = await db.jobApplication.create({
              data: {
                ownerId, company: p.company || "Unknown company", role: p.role || "Unknown role", appliedOn: date,
                source: p.platform, status: "Applied", gmailId: m.id, threadId: m.threadId, needsCheck: !p.confident, statusOn: date,
              },
            });
            apps.push(a);
            applicationId = a.id;
            added++;
            updated += await attachEarlyReplies(ownerId, a);
          } catch { /* already imported by another tab */ }
        }
      } else if (kind !== "other") {
        // A reply: find the application it belongs to.
        const company = p.company || companyFromSender(m.fromName, m.from);
        const target = apps
          .filter((a) => a.appliedOn <= date && (a.threadId === m.threadId || sameCompany(a.company, company)))
          .sort((a, b) => b.appliedOn.localeCompare(a.appliedOn))[0];
        if (target) {
          applicationId = target.id;
          if (await applyReply(target, kind, date)) updated++;
        }
        await db.applicationEmail.createMany({ data: [{ ownerId, gmailId: m.id, kind, date, applicationId, company: company || null, threadId: m.threadId }], skipDuplicates: true });
        continue;
      }
      await db.applicationEmail.createMany({ data: [{ ownerId, gmailId: m.id, kind, date, applicationId }], skipDuplicates: true });
    }

    state.pending = state.pending.slice(batch.length);
    if (!state.pending.length && state.more) {
      // More older mail to read: tell the browser to keep going.
      await setSetting(ownerId, STATE_KEY, JSON.stringify(state));
      return { ok: true, done: false, remaining: 0, total: state.total, added, updated, lastAt: state.lastAt };
    }
    if (!state.pending.length) {
      state.cursor = state.runStart ?? state.startedAt;
      state.before = null;
      state.lastAt = Date.now();
      // 30 days with no reply counts as no response.
      const r = await db.jobApplication.updateMany({
        where: { ownerId, status: "Applied", statusLocked: false, appliedOn: { lt: addDays(todayStr(), -30) } },
        data: { status: "No response", statusOn: todayStr() },
      });
      updated += r.count;
    }
    await setSetting(ownerId, STATE_KEY, JSON.stringify(state));
    return { ok: true, done: !state.pending.length, remaining: state.pending.length, total: state.total, added, updated, lastAt: state.lastAt };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Update an application for a reply. Returns true when something changed. */
async function applyReply(target: JobApplication, kind: MailKind, date: string) {
  const data: Partial<JobApplication> = {};
  if (!target.firstReplyOn || date < target.firstReplyOn) data.firstReplyOn = date;
  const ns = target.statusLocked ? null : nextStatus(target.status, kind);
  if (ns) { data.status = ns; data.statusOn = date; }
  if (!Object.keys(data).length) return false;
  await db.jobApplication.update({ where: { id: target.id }, data });
  Object.assign(target, data);
  return true;
}

/** Replies read before their confirmation (older mail is read last) are attached once the application exists. */
async function attachEarlyReplies(ownerId: string, app: JobApplication) {
  const early = await db.applicationEmail.findMany({
    where: { ownerId, applicationId: null, kind: { in: ["screening", "interview", "offer", "rejected"] }, date: { gte: app.appliedOn } },
    orderBy: { date: "asc" },
  });
  let n = 0;
  for (const e of early) {
    if (e.threadId !== app.threadId && !sameCompany(e.company ?? "", app.company)) continue;
    await db.applicationEmail.update({ where: { id: e.id }, data: { applicationId: app.id } });
    if (await applyReply(app, e.kind as MailKind, e.date)) n++;
  }
  return n;
}

/** Start of the day of the oldest email read so far (plus a day of overlap), for reading further back. */
async function oldestReadSec(ownerId: string) {
  const e = await db.applicationEmail.findFirst({ where: { ownerId }, orderBy: { date: "asc" }, select: { date: true } });
  return e ? Math.floor(Date.parse(`${e.date}T00:00:00Z`) / 1000) + 2 * 86400 : null;
}

function daysBetween(a: string, b: string) {
  return (Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000;
}

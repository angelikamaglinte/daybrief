import "server-only";
import { cache } from "react";
import { getViewer } from "./viewer";
import { getGoogleAccessToken } from "./google-token";
import { demoEvents, demoMails, demoApplicationMails } from "./demo";
import { TZ, addDays, startOfDay, todayStr } from "./time";
import { parseCalendarItems, parseGmailMessage, type CalEvent, type Mail } from "./google-parse";

export type { CalEvent, Mail } from "./google-parse";
export type Result<T> = { ok: true; data: T } | { ok: false; error: string };

async function gfetch(token: string, url: string) {
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
  if (res.status === 401) throw new Error("Google sign-in expired. Sign out and sign in again.");
  if (res.status === 403) throw new Error("Google refused access. Check the API is enabled and the permission was granted.");
  if (!res.ok) throw new Error(`Google returned ${res.status}.`);
  return res.json();
}

/** Calendar events from today through the next 14 days. Cached per request. */
export const getUpcomingEvents = cache(async (): Promise<Result<CalEvent[]>> => {
  const viewer = await getViewer();
  const today = todayStr();
  if (viewer?.demo) return { ok: true, data: demoEvents(today) };
  const token = await getGoogleAccessToken();
  if (!token) return { ok: false, error: "Not connected to Google. Sign out and sign in again." };
  try {
    const q = new URLSearchParams({
      timeMin: startOfDay(today),
      timeMax: startOfDay(addDays(today, 15)),
      singleEvents: "true",
      orderBy: "startTime",
      maxResults: "250",
      timeZone: TZ,
    });
    const j = await gfetch(token, `https://www.googleapis.com/calendar/v3/calendars/primary/events?${q}`);
    return { ok: true, data: parseCalendarItems(j.items ?? []) };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
});

async function gmailSearch(query: string, max: number): Promise<Result<Mail[]>> {
  const token = await getGoogleAccessToken();
  if (!token) return { ok: false, error: "Not connected to Google. Sign out and sign in again." };
  try {
    const list = await gfetch(token, `https://gmail.googleapis.com/gmail/v1/users/me/messages?${new URLSearchParams({ q: query, maxResults: String(max) })}`);
    const ids = ((list.messages ?? []) as { id: string }[]).map((m) => m.id);
    const msgs = await Promise.all(
      ids.map((id) =>
        gfetch(token, `https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date&metadataHeaders=List-Unsubscribe&metadataHeaders=List-Id&metadataHeaders=Precedence`)
      )
    );
    return { ok: true, data: msgs.map(parseGmailMessage) };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

// Unread inbox mail from the last 3 days, outside Promotions/Social/Updates/Forums.
export const NEEDS_ATTENTION_QUERY =
  "in:inbox is:unread newer_than:3d -category:promotions -category:social -category:updates -category:forums";

// Confirmation emails that usually mean "you applied".
export const APPLICATION_QUERY =
  'newer_than:14d -from:jobalert ("thank you for applying" OR "thanks for applying" OR "application received" OR "received your application" OR "your application to" OR "your application for" OR "application has been submitted")';

export const getInbox = cache(async (): Promise<Result<Mail[]>> => {
  const viewer = await getViewer();
  if (viewer?.demo) return { ok: true, data: demoMails() };
  return gmailSearch(NEEDS_ATTENTION_QUERY, 20);
});

export const getApplicationMails = cache(async (): Promise<Result<Mail[]>> => {
  const viewer = await getViewer();
  if (viewer?.demo) return { ok: true, data: demoApplicationMails() };
  return gmailSearch(APPLICATION_QUERY, 15);
});

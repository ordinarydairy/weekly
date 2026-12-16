import { addDays, DAYS, isoDate, parseISODate, type DayKey } from "./model";

export type CalendarEvent = {
  id: string;
  calendarId: string;
  calendarName: string;
  color: string;
  title: string;
  day: DayKey;
  /** Local calendar date, YYYY-MM-DD. */
  date: string;
  when: string;
  htmlLink?: string;
  location?: string;
  /** Minutes from midnight. Missing for all-day events. */
  startMin?: number;
  endMin?: number;
  sort: number;
};

export type GoogleCalendar = {
  id: string;
  name: string;
  color: string;
  primary: boolean;
  selected: boolean;
};

export class CalendarError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "CalendarError";
    this.status = status;
  }
}

const TOKEN_KEY = "weekly.gcal.token";
const OAUTH_STATE = "weekly.gcal.oauth.state";
const OAUTH_RESULT = "weekly.gcal.oauth.result";
const OAUTH_WAITING = "weekly.gcal.oauth.waiting";
const OAUTH_ERROR = "weekly.gcal.oauth.error";
const NEED_CONSENT = "weekly.gcal.needConsent";
const SCOPE = [
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/calendar.calendarlist.readonly",
  "https://www.googleapis.com/auth/userinfo.email",
  "https://www.googleapis.com/auth/userinfo.profile",
].join(" ");

export type GoogleAccount = {
  email?: string;
  name?: string;
  picture?: string;
};

type SavedToken = {
  accessToken: string;
  expiresAt: number;
};

function consumePendingResult(): string | null {
  const raw = localStorage.getItem(OAUTH_RESULT);
  if (!raw) return null;
  localStorage.removeItem(OAUTH_RESULT);
  try {
    const payload = JSON.parse(raw) as OAuthPayload;
    if (!payload.token) return null;
    rememberToken(payload.token, payload.expiresIn ?? 3600);
    return payload.token;
  } catch {
    return null;
  }
}

export function loadSavedToken(): string | null {
  const pending = consumePendingResult();
  if (pending) return pending;
  try {
    const raw = sessionStorage.getItem(TOKEN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedToken;
    if (!parsed.accessToken || parsed.expiresAt < Date.now() + 15_000) {
      sessionStorage.removeItem(TOKEN_KEY);
      return null;
    }
    return parsed.accessToken;
  } catch {
    return null;
  }
}

export function clearSavedToken(): void {
  sessionStorage.removeItem(TOKEN_KEY);
}

function rememberToken(accessToken: string, expiresIn: number): void {
  const payload: SavedToken = {
    accessToken,
    expiresAt: Date.now() + Math.max(30, expiresIn - 60) * 1000,
  };
  sessionStorage.setItem(TOKEN_KEY, JSON.stringify(payload));
  sessionStorage.removeItem(NEED_CONSENT);
}

function accessDeniedMessage(raw: string | undefined): string {
  const text = raw?.trim() || "";
  if (/redirect_uri_mismatch/i.test(text)) {
    return `Google rejected the return address. In the OAuth client, add ${window.location.origin} as an Authorized redirect URI.`;
  }
  if (/access_denied/i.test(text)) {
    return "Google blocked this sign-in (403 access_denied). On the Cloud project’s Audience page, set the app to Testing and add the exact Google account you are signing in with as a test user.";
  }
  return text || "Google didn’t grant calendar access.";
}

type OAuthPayload = { token?: string; expiresIn?: number; error?: string };

export function takeOAuthError(): string | null {
  const message = sessionStorage.getItem(OAUTH_ERROR);
  if (!message) return null;
  sessionStorage.removeItem(OAUTH_ERROR);
  return message;
}

/** Saves the token when Google sends this tab back. */
export function takeOAuthResult(): void {
  const hash = window.location.hash.startsWith("#") ? window.location.hash.slice(1) : "";
  if (!hash.includes("access_token") && !hash.includes("error=")) return;
  const params = new URLSearchParams(hash);
  const state = params.get("state");
  const expected = sessionStorage.getItem(OAUTH_WAITING) || localStorage.getItem(OAUTH_STATE);
  history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
  sessionStorage.removeItem(OAUTH_WAITING);
  localStorage.removeItem(OAUTH_STATE);
  const error = params.get("error");
  if (error) {
    sessionStorage.setItem(OAUTH_ERROR, accessDeniedMessage(params.get("error_description") || error));
    return;
  }
  if (expected && state !== expected) {
    sessionStorage.setItem(OAUTH_ERROR, "Google returned a sign-in that didn’t match this page. Try again.");
    return;
  }
  const token = params.get("access_token");
  if (!token) {
    sessionStorage.setItem(OAUTH_ERROR, "Google didn’t grant calendar access.");
    return;
  }
  rememberToken(token, Number(params.get("expires_in")) || 3600);
}

export function requestAccessToken(clientId: string): Promise<string> {
  const state = crypto.randomUUID();
  sessionStorage.setItem(OAUTH_WAITING, state);
  localStorage.setItem(OAUTH_STATE, state);
  localStorage.removeItem(OAUTH_RESULT);
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: window.location.origin,
    response_type: "token",
    scope: SCOPE,
    include_granted_scopes: "true",
    state,
    prompt: sessionStorage.getItem(NEED_CONSENT) ? "consent select_account" : "select_account",
  });
  window.location.assign(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
  return new Promise(() => undefined);
}

export async function fetchGoogleAccount(token: string): Promise<GoogleAccount> {
  const response = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) return {};
  const body = (await response.json()) as GoogleAccount;
  return {
    email: typeof body.email === "string" ? body.email : undefined,
    name: typeof body.name === "string" ? body.name : undefined,
    picture: typeof body.picture === "string" && body.picture.startsWith("https://") ? body.picture : undefined,
  };
}

export function revokeToken(token: string): void {
  clearSavedToken();
  void fetch("https://oauth2.googleapis.com/revoke", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `token=${encodeURIComponent(token)}`,
  }).catch(() => undefined);
}

async function readError(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: { message?: string }; error_description?: string };
    return body.error?.message || body.error_description || `Calendar request failed (${response.status}).`;
  } catch {
    return `Calendar request failed (${response.status}).`;
  }
}

async function calendarFetch(token: string, path: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(`https://www.googleapis.com/calendar/v3${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (response.status === 401) {
    clearSavedToken();
    throw new CalendarError("Calendar session expired. Connect again.", 401);
  }
  if (!response.ok) {
    throw new CalendarError(await readError(response), response.status);
  }
  return response;
}

type GoogleEvent = {
  id?: string;
  iCalUID?: string;
  status?: string;
  summary?: string;
  htmlLink?: string;
  eventType?: string;
  location?: string;
  organizer?: { email?: string; self?: boolean };
  start?: { date?: string; dateTime?: string };
  end?: { date?: string; dateTime?: string };
};

type CalendarListItem = {
  id?: string;
  summary?: string;
  backgroundColor?: string;
  foregroundColor?: string;
  primary?: boolean;
  selected?: boolean;
  accessRole?: string;
};

export async function listCalendars(token: string): Promise<GoogleCalendar[]> {
  const calendars: GoogleCalendar[] = [];
  let pageToken = "";
  do {
    const params = new URLSearchParams({ showHidden: "true", maxResults: "250" });
    if (pageToken) params.set("pageToken", pageToken);
    const response = await calendarFetch(token, `/users/me/calendarList?${params.toString()}`);
    const body = (await response.json()) as { items?: CalendarListItem[]; nextPageToken?: string };
    for (const item of body.items ?? []) {
      if (!item.id || item.accessRole === "freeBusyReader") continue;
      calendars.push({
        id: item.id,
        name: item.summary?.trim() || (item.primary ? "Primary" : "Calendar"),
        color: item.backgroundColor || "#7aa7d9",
        primary: Boolean(item.primary),
        selected: item.selected !== false,
      });
    }
    pageToken = body.nextPageToken ?? "";
  } while (pageToken);
  if (calendars.length === 0) {
    calendars.push({ id: "primary", name: "Primary", color: "#7aa7d9", primary: true, selected: true });
  }
  return calendars;
}

function minutesOf(iso: string): number | undefined {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return undefined;
  return date.getHours() * 60 + date.getMinutes();
}

function formatRange(startIso: string, endIso?: string): string {
  const start = formatClock(startIso, false);
  if (!endIso) return formatClock(startIso, true);
  const end = formatClock(endIso, true);
  return end ? `${start} – ${end}` : start;
}

function dayForIso(weekStart: Date, iso: string): DayKey | null {
  const startIso = isoDate(weekStart);
  const start = parseISODate(startIso);
  const target = parseISODate(iso);
  const diff = Math.round((target.getTime() - start.getTime()) / 86_400_000);
  if (diff < 0 || diff > 6) return null;
  return DAYS[diff].key;
}

function formatClock(iso: string, withPeriod: boolean): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  let hour = date.getHours();
  const minute = date.getMinutes().toString().padStart(2, "0");
  const period = hour >= 12 ? "pm" : "am";
  hour = hour % 12 || 12;
  return withPeriod ? `${hour}:${minute}${period}` : `${hour}:${minute}`;
}

async function eventsForCalendar(
  token: string,
  calendar: GoogleCalendar,
  timeMin: string,
  timeMax: string,
): Promise<GoogleEvent[]> {
  const items: GoogleEvent[] = [];
  let pageToken = "";
  try {
    do {
      const params = new URLSearchParams({
        timeMin,
        timeMax,
        singleEvents: "true",
        orderBy: "startTime",
        maxResults: "250",
      });
      if (pageToken) params.set("pageToken", pageToken);
      const response = await calendarFetch(
        token,
        `/calendars/${encodeURIComponent(calendar.id)}/events?${params.toString()}`,
      );
      const body = (await response.json()) as { items?: GoogleEvent[]; nextPageToken?: string };
      items.push(...(body.items ?? []));
      pageToken = body.nextPageToken ?? "";
    } while (pageToken);
  } catch (error) {
    if (error instanceof CalendarError && (error.status === 403 || error.status === 404)) return [];
    throw error;
  }
  return items;
}

function expandEvents(
  items: GoogleEvent[],
  calendar: GoogleCalendar,
  rangeStart: Date,
  rangeEnd: Date,
): CalendarEvent[] {
  const events: CalendarEvent[] = [];
  const rangeStartIso = isoDate(rangeStart);
  const rangeEndIso = isoDate(rangeEnd);
  for (const item of items) {
    if (!item.id || item.status === "cancelled" || item.eventType === "workingLocation") continue;
    const base = {
      id: item.id,
      calendarId: calendar.id,
      calendarName: calendar.name,
      color: calendar.color,
      title: item.summary?.trim() || "(no title)",
      htmlLink: item.htmlLink,
      location: item.location?.trim() || undefined,
    };
    if (item.start?.date) {
      const endIso = item.end?.date ?? item.start.date;
      let cursor = parseISODate(item.start.date);
      const end = parseISODate(endIso);
      let guard = 0;
      while (cursor < end && guard < 40) {
        const date = isoDate(cursor);
        if (date >= rangeStartIso && date < rangeEndIso) {
          events.push({
            ...base,
            day: dayForIso(rangeStart, date) ?? "mon",
            date,
            when: "all day",
            sort: cursor.getTime(),
          });
        }
        cursor = addDays(cursor, 1);
        guard += 1;
      }
      continue;
    }
    if (!item.start?.dateTime) continue;
    const start = new Date(item.start.dateTime);
    const date = isoDate(start);
    if (date < rangeStartIso || date >= rangeEndIso) continue;
    const startMin = minutesOf(item.start.dateTime);
    const endMin = item.end?.dateTime ? minutesOf(item.end.dateTime) : undefined;
    events.push({
      ...base,
      day: dayForIso(rangeStart, date) ?? "mon",
      date,
      when: formatRange(item.start.dateTime, item.end?.dateTime),
      startMin,
      endMin: endMin !== undefined && startMin !== undefined ? Math.max(endMin, startMin + 20) : endMin,
      sort: start.getTime(),
    });
  }
  return events;
}

async function listRange(
  token: string,
  calendars: GoogleCalendar[],
  rangeStart: Date,
  rangeEnd: Date,
): Promise<CalendarEvent[]> {
  const ordered = [...calendars].sort((a, b) => Number(b.primary) - Number(a.primary));
  const timeMin = rangeStart.toISOString();
  const timeMax = new Date(rangeEnd.getFullYear(), rangeEnd.getMonth(), rangeEnd.getDate()).toISOString();
  const batches = await Promise.all(
    ordered.map(async (calendar) => ({
      calendar,
      items: await eventsForCalendar(token, calendar, timeMin, timeMax),
    })),
  );
  const identity = new Map<string, string>();
  for (const batch of batches) {
    for (const item of batch.items) {
      if (!item.id) continue;
      identity.set(`${batch.calendar.id}:${item.id}`, item.iCalUID || `${batch.calendar.id}:${item.id}`);
    }
  }
  const seen = new Set<string>();
  const kept: CalendarEvent[] = [];
  for (const batch of batches) {
    for (const event of expandEvents(batch.items, batch.calendar, rangeStart, rangeEnd)) {
      const key = `${identity.get(`${event.calendarId}:${event.id}`) ?? event.id}:${event.date}:${event.startMin ?? "all"}`;
      if (seen.has(key)) continue;
      seen.add(key);
      kept.push(event);
    }
  }
  return kept.sort((a, b) => a.sort - b.sort);
}

export type WeekLoad = {
  calendars: GoogleCalendar[];
  events: CalendarEvent[];
  warning?: string;
};

export async function loadWeek(token: string, weekStartIso: string): Promise<WeekLoad> {
  const weekStart = parseISODate(weekStartIso);
  const weekEnd = addDays(weekStart, 7);
  let calendars: GoogleCalendar[];
  let warning: string | undefined;
  try {
    calendars = await listCalendars(token);
  } catch (error) {
    if (error instanceof CalendarError && error.status === 403) {
      sessionStorage.setItem(NEED_CONSENT, "1");
      calendars = [{ id: "primary", name: "Primary", color: "#7aa7d9", primary: true, selected: true }];
      warning = "Sign in again to show every Google calendar.";
    } else {
      throw error;
    }
  }
  const events = await listRange(token, calendars, weekStart, weekEnd);
  return {
    calendars,
    events: events.map((event) => ({ ...event, day: dayForIso(weekStart, event.date) ?? event.day })),
    warning,
  };
}

export async function listMonthEvents(
  token: string,
  year: number,
  month: number,
  calendars: GoogleCalendar[],
): Promise<CalendarEvent[]> {
  const start = new Date(year, month, 1);
  const end = new Date(year, month + 1, 1);
  return listRange(token, calendars, start, end);
}

export async function createAllDayEvent(
  token: string,
  title: string,
  dateIso: string,
): Promise<{ id: string; htmlLink?: string }> {
  const [year, month, day] = dateIso.split("-").map(Number);
  const end = new Date(year, (month || 1) - 1, (day || 1) + 1);
  const endIso = isoDate(end);
  const response = await calendarFetch(token, "/calendars/primary/events", {
    method: "POST",
    body: JSON.stringify({
      summary: title,
      description: "Added from weekly",
      start: { date: dateIso },
      end: { date: endIso },
    }),
  });
  const created = (await response.json()) as { id?: string; htmlLink?: string };
  if (!created.id) throw new CalendarError("Google didn’t return the new event.", 500);
  return { id: created.id, htmlLink: created.htmlLink };
}

export async function deleteEvent(token: string, eventId: string): Promise<void> {
  const response = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`,
    { method: "DELETE", headers: { Authorization: `Bearer ${token}` } },
  );
  if (response.status === 401) {
    clearSavedToken();
    throw new CalendarError("Calendar session expired. Connect again.", 401);
  }
  if (!response.ok && response.status !== 404 && response.status !== 410) {
    throw new CalendarError(await readError(response), response.status);
  }
}

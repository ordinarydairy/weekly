export type DayKey = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

export type TaskKind = "check" | "link" | "plain";

export type Task = {
  id: string;
  text: string;
  kind: TaskKind;
  done: boolean;
  eventId?: string;
  eventLink?: string;
  /** False when the task only points at an existing calendar event. */
  owned?: boolean;
};

export type DueItem = {
  id: string;
  text: string;
  eventId?: string;
};

export type Section = {
  id: string;
  label: string;
  dueNote?: string;
  dueItems: DueItem[];
  tasks: Task[];
};

export type NoteMark = "orange" | "red" | "none";

export type NoteItem = {
  id: string;
  text: string;
  mark: NoteMark;
};

export type NoteGroup = {
  id: string;
  title: string;
  tone: "quiet" | "strong";
  items: NoteItem[];
};

export type Comment = {
  id: string;
  text: string;
  at: string;
};

export type WeekData = {
  days: Record<DayKey, Section[]>;
  notes: NoteGroup[];
};

export type ThemeId = "auto" | "sky" | "dusk" | "sunrise" | "midnight";

export type PaletteId = Exclude<ThemeId, "auto">;

export const THEMES: { id: ThemeId; label: string }[] = [
  { id: "auto", label: "Auto" },
  { id: "sky", label: "Sky" },
  { id: "dusk", label: "Dusk" },
  { id: "sunrise", label: "Sunrise" },
  { id: "midnight", label: "Midnight" },
];

/** Sunrise from 6:00 through 17:59. Midnight the rest of the day. */
export function themeForTime(date = new Date()): "sunrise" | "midnight" {
  const hour = date.getHours();
  return hour >= 6 && hour < 18 ? "sunrise" : "midnight";
}

export function resolveTheme(theme: ThemeId, date = new Date()): PaletteId {
  return theme === "auto" ? themeForTime(date) : theme;
}

export type AppData = {
  comments: Comment[];
  weeks: Record<string, WeekData>;
  clientId: string;
  showEvents: boolean;
  theme: ThemeId;
  showPet: boolean;
};

export const DAYS: { key: DayKey; name: string; color: string }[] = [
  { key: "mon", name: "Monday", color: "#e03e3e" },
  { key: "tue", name: "Tuesday", color: "#d9730d" },
  { key: "wed", name: "Wednesday", color: "#b58105" },
  { key: "thu", name: "Thursday", color: "#0f7b6c" },
  { key: "fri", name: "Friday", color: "#0b6e99" },
  { key: "sat", name: "Saturday", color: "#6940a5" },
  { key: "sun", name: "Sunday", color: "#ad1a72" },
];

const STORAGE_KEY = "weekly.v1";

export function uid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return Math.random().toString(36).slice(2, 10);
}

export function startOfWeek(date: Date): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const weekday = copy.getDay();
  const delta = weekday === 0 ? -6 : 1 - weekday;
  copy.setDate(copy.getDate() + delta);
  return copy;
}

export function addDays(date: Date, days: number): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  copy.setDate(copy.getDate() + days);
  return copy;
}

export function isoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function parseISODate(iso: string): Date {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, (month || 1) - 1, day || 1);
}

export function nextIso(iso: string): string {
  return isoDate(addDays(parseISODate(iso), 1));
}

export function dateForDay(weekStartIso: string, key: DayKey): string {
  const index = DAYS.findIndex((day) => day.key === key);
  return isoDate(addDays(parseISODate(weekStartIso), index));
}

export function todayKey(weekStartIso: string): DayKey | null {
  const today = isoDate(new Date());
  const start = parseISODate(weekStartIso);
  for (let index = 0; index < DAYS.length; index += 1) {
    if (isoDate(addDays(start, index)) === today) return DAYS[index].key;
  }
  return null;
}

export function formatHeaderDate(weekStartIso: string): string {
  const today = new Date();
  if (weekStartIso === isoDate(startOfWeek(today))) {
    return today.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  }
  return formatWeekLabel(weekStartIso);
}

/** Phone header range. The end is the morning after Sunday, so Dec 14–20 reads Dec 14–21. */
export function formatWeekSpan(weekStartIso: string): string {
  const start = parseISODate(weekStartIso);
  const end = addDays(start, 7);
  const month = (date: Date) => date.toLocaleDateString(undefined, { month: "short" });
  const sameMonth = start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear();
  const right = sameMonth ? String(end.getDate()) : `${month(end)} ${end.getDate()}`;
  return `${month(start)} ${start.getDate()}–${right}`;
}

export function formatWeekLabel(weekStartIso: string): string {
  const start = parseISODate(weekStartIso);
  const end = addDays(start, 6);
  const month = (date: Date) => date.toLocaleDateString(undefined, { month: "short" });
  const sameMonth = start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear();
  const left = `${month(start)} ${start.getDate()}`;
  const right = sameMonth ? String(end.getDate()) : `${month(end)} ${end.getDate()}`;
  const year =
    start.getFullYear() === end.getFullYear()
      ? start.getFullYear() === new Date().getFullYear()
        ? ""
        : `, ${start.getFullYear()}`
      : `, ${start.getFullYear()}–${end.getFullYear()}`;
  return `${left} – ${right}${year}`;
}

export function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function task(id: string, text: string, kind: TaskKind, done = false): Task {
  return { id, text, kind, done };
}

function section(id: string, label: string, tasks: Task[], dueNote?: string): Section {
  const dueItems = dueNote?.trim() ? [{ id: `${id}-note`, text: dueNote.trim() }] : [];
  return { id, label, tasks, dueItems };
}

export function emptyWeek(): WeekData {
  const days = {} as WeekData["days"];
  for (const day of DAYS) {
    days[day.key] = [section(`${day.key}-due`, "due", [])];
  }
  return {
    days,
    notes: [],
  };
}

export function seedWeek(): WeekData {
  return {
    days: {
      mon: [
        section("mon-due", "due", [
          task("mon-1", "matlab project !!", "link"),
          task("mon-2", "math problem set", "plain"),
        ]),
      ],
      tue: [
        section("tue-due", "due", [
          task("tue-1", "roboclub 5-7", "check"),
          task("tue-2", "meche hw", "check"),
          task("tue-3", "Project", "check"),
        ]),
      ],
      wed: [
        section("wed-due", "due", [
          task("wed-1", "study 254", "check"),
          task("wed-2", "Project", "check"),
          task("wed-3", "254 hw", "check"),
        ]),
      ],
      thu: [
        section(
          "thu-due",
          "due",
          [
            task("thu-1", "Finish project", "check"),
            task("thu-2", "study", "check"),
          ],
          "meche demo",
        ),
      ],
      fri: [
        section("fri-due", "due", [
          task("fri-1", "254 problem set 2,", "link"),
          task("fri-2", "24101 lecture hw 2", "link"),
          task("fri-3", "Submit project", "link"),
        ]),
        section("fri-study", "STUDY", [
          task("fri-4", "112 assessment 5:30", "plain"),
          task("fri-5", "roboclub 6-7", "link"),
        ]),
      ],
      sat: [section("sat-due", "due", [task("sat-1", "idk", "link")])],
      sun: [section("sun-due", "due", [task("sun-1", "idk", "link")], "idk")],
    },
    notes: [],
  };
}

function freshApp(): AppData {
  const key = isoDate(startOfWeek(new Date()));
  return {
    comments: [],
    weeks: { [key]: seedWeek() },
    clientId: "",
    showEvents: true,
    theme: "auto",
    showPet: true,
  };
}

function isComment(value: unknown): value is Comment {
  if (!value || typeof value !== "object") return false;
  const comment = value as Partial<Comment>;
  return typeof comment.id === "string" && typeof comment.text === "string" && typeof comment.at === "string";
}

function asTask(value: unknown): Task | null {
  if (!value || typeof value !== "object") return null;
  const taskValue = value as Partial<Task>;
  if (typeof taskValue.id !== "string" || typeof taskValue.text !== "string") return null;
  const kind: TaskKind =
    taskValue.kind === "check" || taskValue.kind === "link" || taskValue.kind === "plain"
      ? taskValue.kind
      : "plain";
  return {
    id: taskValue.id,
    text: taskValue.text,
    kind,
    done: Boolean(taskValue.done),
    eventId: typeof taskValue.eventId === "string" ? taskValue.eventId : undefined,
    eventLink: typeof taskValue.eventLink === "string" ? taskValue.eventLink : undefined,
    owned: typeof taskValue.owned === "boolean" ? taskValue.owned : undefined,
  };
}

function asDueItems(source: Partial<Section>, sectionId: string): DueItem[] {
  if (Array.isArray(source.dueItems)) {
    const items: DueItem[] = [];
    source.dueItems.forEach((item, index) => {
      const due = item as Partial<DueItem>;
      if (typeof due.text !== "string" || !due.text.trim()) return;
      const next: DueItem = {
        id: typeof due.id === "string" ? due.id : `${sectionId}-due-${index}`,
        text: due.text.trim(),
      };
      if (typeof due.eventId === "string") next.eventId = due.eventId;
      items.push(next);
    });
    return items;
  }
  if (typeof source.dueNote === "string" && source.dueNote.trim()) {
    return [{ id: `${sectionId}-note`, text: source.dueNote.trim() }];
  }
  return [];
}

function asWeek(value: unknown): WeekData | null {
  if (!value || typeof value !== "object") return null;
  const week = value as Partial<WeekData>;
  if (!week.days || typeof week.days !== "object" || !Array.isArray(week.notes)) return null;
  const days = {} as WeekData["days"];
  for (const day of DAYS) {
    const sections = week.days[day.key];
    if (!Array.isArray(sections) || sections.length === 0) {
      days[day.key] = [section(`${day.key}-due`, "due", [])];
      continue;
    }
    days[day.key] = sections.map((sectionValue, index) => {
      const source = sectionValue as Partial<Section>;
      const tasks = Array.isArray(source.tasks)
        ? source.tasks.map(asTask).filter((item): item is Task => item !== null)
        : [];
      const id = typeof source.id === "string" ? source.id : `${day.key}-${index}`;
      return {
        id,
        label: typeof source.label === "string" ? source.label : "due",
        dueItems: asDueItems(source, id),
        tasks,
      };
    });
  }
  const notes: NoteGroup[] = week.notes.map((group, index) => {
    const source = group as Partial<NoteGroup>;
    const items = Array.isArray(source.items)
      ? source.items
          .map((item) => {
            const note = item as Partial<NoteItem>;
            if (typeof note.id !== "string" || typeof note.text !== "string") return null;
            const mark: NoteMark = note.mark === "orange" || note.mark === "red" ? note.mark : "none";
            return { id: note.id, text: note.text, mark };
          })
          .filter((item): item is NoteItem => item !== null)
      : [];
    return {
      id: typeof source.id === "string" ? source.id : `note-${index}`,
      title: typeof source.title === "string" ? source.title : "list",
      tone: source.tone === "quiet" ? "quiet" : "strong",
      items,
    };
  });
  return { days, notes };
}

export function loadApp(): AppData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return freshApp();
    const parsed = JSON.parse(raw) as Partial<AppData>;
    if (!parsed.weeks || typeof parsed.weeks !== "object") return freshApp();
    const weeks: Record<string, WeekData> = {};
    for (const [key, value] of Object.entries(parsed.weeks)) {
      const week = asWeek(value);
      if (week) weeks[key] = week;
    }
    if (Object.keys(weeks).length === 0) return freshApp();
    const comments = Array.isArray(parsed.comments) ? parsed.comments.filter(isComment) : [];
    return {
      comments,
      weeks,
      clientId: typeof parsed.clientId === "string" ? parsed.clientId : "",
      showEvents: parsed.showEvents !== false,
      theme: THEMES.some((theme) => theme.id === parsed.theme) ? (parsed.theme as ThemeId) : "auto",
      showPet: parsed.showPet !== false,
    };
  } catch {
    return freshApp();
  }
}

export function saveApp(data: AppData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Storage can be full or blocked. The board still works for this visit.
  }
}

export function activeClientId(data: AppData): string {
  const stored = data.clientId.trim();
  if (stored) return stored;
  return (import.meta.env.VITE_GOOGLE_CLIENT_ID ?? "").trim();
}

export function validClientId(clientId: string): boolean {
  return clientId.trim().endsWith(".apps.googleusercontent.com") && clientId.trim().length > 24;
}

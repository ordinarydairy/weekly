import { useEffect, useRef, useState } from "react";
import {
  CalendarError,
  clearSavedToken,
  createAllDayEvent,
  deleteEvent,
  fetchGoogleAccount,
  listCalendars,
  listMonthEvents,
  loadSavedToken,
  loadWeek,
  requestAccessToken,
  takeOAuthError,
  revokeToken,
  type CalendarEvent,
  type GoogleAccount,
  type GoogleCalendar,
} from "./google";
import { CalendarIcon, Chevron, DayIcon, FlipIcon, GoogleMark, MenuIcon, PetMark } from "./icons";
import {
  DAYS,
  THEMES,
  activeClientId,
  addDays,
  dateForDay,
  emptyWeek,
  formatHeaderDate,
  formatWeekSpan,
  isoDate,
  loadApp,
  parseISODate,
  resolveTheme,
  saveApp,
  seedWeek,
  startOfWeek,
  themeForTime,
  todayKey,
  uid,
  validClientId,
  type AppData,
  type DayKey,
  type DueItem,
  type Section,
  type Task,
  type TaskKind,
  type ThemeId,
  type WeekData,
} from "./model";

const KIND_ORDER: TaskKind[] = ["check", "link", "plain"];

const KIND_NAME: Record<TaskKind, string> = {
  check: "Checkbox",
  link: "Blue text",
  plain: "Plain text",
};

function patchWeek(data: AppData, key: string, recipe: (week: WeekData) => WeekData): AppData {
  const current = data.weeks[key] ?? emptyWeek();
  return { ...data, weeks: { ...data.weeks, [key]: recipe(current) } };
}

function safeHttps(link?: string): string | undefined {
  if (!link) return undefined;
  try {
    const url = new URL(link);
    if (url.protocol !== "https:") return undefined;
    return url.toString();
  } catch {
    return undefined;
  }
}

function nextKind(kind: TaskKind): TaskKind {
  const index = KIND_ORDER.indexOf(kind);
  return KIND_ORDER[(index + 1) % KIND_ORDER.length];
}

function InlineEdit({
  value,
  onCommit,
  className,
  ariaLabel,
  placeholder,
  allowEmpty = false,
  startToken = 0,
}: {
  value: string;
  onCommit: (next: string) => void;
  className?: string;
  ariaLabel: string;
  placeholder?: string;
  allowEmpty?: boolean;
  startToken?: number;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const skip = useRef(false);

  useEffect(() => {
    if (!editing) setDraft(value);
  }, [editing, value]);

  useEffect(() => {
    if (startToken > 0) setEditing(true);
  }, [startToken]);

  if (!editing) {
    if (!value) {
      return (
        <button type="button" className="sr" onClick={() => setEditing(true)}>
          {placeholder || "Edit"}
        </button>
      );
    }
    return (
      <button type="button" className={`edit-button ${className ?? ""}`} onClick={() => setEditing(true)}>
        {value}
      </button>
    );
  }

  return (
    <input
      autoFocus
      aria-label={ariaLabel}
      className={`edit-input ${className ?? ""}`}
      value={draft}
      placeholder={placeholder}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        if (skip.current) {
          skip.current = false;
          return;
        }
        const next = draft.trim();
        setEditing(false);
        if (!next && !allowEmpty) {
          setDraft(value);
          return;
        }
        if (next !== value) onCommit(next);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          event.currentTarget.blur();
        }
        if (event.key === "Escape") {
          event.preventDefault();
          skip.current = true;
          setDraft(value);
          setEditing(false);
        }
      }}
    />
  );
}

function EventLinkMenu({
  events,
  linkedId,
  onLink,
}: {
  events: CalendarEvent[];
  linkedId?: string;
  onLink: (eventId: string | null) => void;
}) {
  return (
    <div className="menu" role="menu">
      <p className="menu-label">Link to a calendar event</p>
      {events.length === 0 ? <p className="menu-empty">No events this day</p> : null}
      {events.map((event) => (
        <button
          key={event.id}
          type="button"
          role="menuitemradio"
          aria-checked={linkedId === event.id}
          onClick={() => onLink(linkedId === event.id ? null : event.id)}
        >
          {event.when} · {event.title}
        </button>
      ))}
      {linkedId ? (
        <button type="button" role="menuitem" onClick={() => onLink(null)}>
          Unlink
        </button>
      ) : null}
    </div>
  );
}

function DueList({
  items,
  events,
  menuId,
  onToggleMenu,
  onChange,
  onLink,
}: {
  items: DueItem[];
  events: CalendarEvent[];
  menuId: string | null;
  onToggleMenu: (id: string) => void;
  onChange: (items: DueItem[]) => void;
  onLink: (itemId: string, eventId: string | null) => void;
}) {
  const [draft, setDraft] = useState("");
  const [adding, setAdding] = useState(false);
  return (
    <div className={`due-block${items.length === 0 ? " is-empty" : ""}`}>
      <div className="due-key">due:</div>
      <ul className="due-items">
        {items.map((item) => (
          <li key={item.id} className={item.eventId ? "is-linked" : ""}>
            <InlineEdit
              value={item.text}
              ariaLabel={`Edit due “${item.text}”`}
              className="due-note"
              onCommit={(text) =>
                onChange(
                  text.trim()
                    ? items.map((entry) => (entry.id === item.id ? { ...entry, text: text.trim() } : entry))
                    : items.filter((entry) => entry.id !== item.id),
                )
              }
            />
            <div className="menu-root" data-menu-root="">
              <button
                type="button"
                className="mini-btn"
                aria-label={`Link “${item.text}” to a calendar event`}
                aria-expanded={menuId === item.id}
                onClick={() => onToggleMenu(item.id)}
              >
                ···
              </button>
              {menuId === item.id ? (
                <EventLinkMenu events={events} linkedId={item.eventId} onLink={(eventId) => onLink(item.id, eventId)} />
              ) : null}
            </div>
          </li>
        ))}
      </ul>
      {adding ? (
        <form
          className="add-row due-add"
          onSubmit={(event) => {
            event.preventDefault();
            const text = draft.trim();
            if (!text) return;
            onChange([...items, { id: uid(), text }]);
            setDraft("");
            setAdding(false);
          }}
        >
          <input
            autoFocus
            aria-label="New due line"
            placeholder="Due line"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={() => {
              if (!draft.trim()) setAdding(false);
            }}
          />
        </form>
      ) : (
        <button type="button" className="due-add" onClick={() => setAdding(true)}>
          {items.length === 0 ? "due:" : "Add a due line"}
        </button>
      )}
    </div>
  );
}

function themeEventColor(key: string): string {
  let hash = 0;
  for (let index = 0; index < key.length; index += 1) hash = (hash + key.charCodeAt(index)) % 5;
  return `var(--event-${hash})`;
}

function eventColor(event: CalendarEvent): string {
  return themeEventColor(event.calendarId || event.id);
}

function eventInk(color: string): string {
  const raw = color.trim().replace("#", "");
  if (!/^[\da-f]{6}$/i.test(raw)) return "#1c1c1c";
  const r = Number.parseInt(raw.slice(0, 2), 16);
  const g = Number.parseInt(raw.slice(2, 4), 16);
  const b = Number.parseInt(raw.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.62 ? "#1c1c1c" : "#fff";
}

function EventPreview({ event, dateLabel }: { event: CalendarEvent; dateLabel: string }) {
  const href = safeHttps(event.htmlLink);
  const body = (
    <>
      <strong>{event.title}</strong>
      <span>
        {dateLabel}
        {event.when ? ` · ${event.when}` : ""}
      </span>
      {event.location ? <span>{event.location}</span> : null}
    </>
  );
  const background = eventColor(event);
  const tone = { background, color: eventInk(background) };
  return href ? (
    <a className="event-preview" href={href} target="_blank" rel="noreferrer" style={tone}>
      {body}
    </a>
  ) : (
    <div className="event-preview" style={tone}>
      {body}
    </div>
  );
}

function hourLabel(hour: number): string {
  const normalized = ((hour % 24) + 24) % 24;
  const suffix = normalized >= 12 ? "PM" : "AM";
  const twelve = normalized % 12 || 12;
  return `${twelve} ${suffix}`;
}

function DayTimeline({ events, isToday, dateLabel }: { events: CalendarEvent[]; isToday: boolean; dateLabel: string }) {
  const timed = events.filter((event) => event.startMin !== undefined);
  const allDay = events.filter((event) => event.startMin === undefined);
  const earliest = timed.reduce((min, event) => Math.min(min, event.startMin ?? min), 16 * 60);
  const latest = timed.reduce((max, event) => Math.max(max, event.endMin ?? (event.startMin ?? 0) + 60), 21 * 60);
  const startHour = Math.max(0, Math.floor(earliest / 60) - 1);
  const endHour = Math.min(24, Math.ceil(latest / 60) + 1);
  const hourHeight = 74;
  const height = Math.max(1, endHour - startHour) * hourHeight;
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const showNow = isToday && nowMin >= startHour * 60 && nowMin <= endHour * 60;

  return (
    <div className="timeline">
      {allDay.map((event) => (
        <div key={`${event.calendarId}-${event.id}-all`} className="timeline-allday" style={{ background: eventColor(event), color: eventInk(eventColor(event)) }}>
          {event.title}
        </div>
      ))}
      {timed.length === 0 && allDay.length === 0 ? <p className="timeline-empty">Nothing on the calendar for this day.</p> : null}
      {timed.length > 0 ? (
        <div className="timeline-grid" style={{ height }}>
          {Array.from({ length: endHour - startHour + 1 }, (_, index) => {
            const hour = startHour + index;
            return (
              <div key={hour} className="timeline-hour" style={{ top: index * hourHeight }}>
                <span>{hourLabel(hour)}</span>
                <i />
              </div>
            );
          })}
          {timed.map((event) => {
            const start = event.startMin ?? startHour * 60;
            const end = event.endMin ?? start + 50;
            const top = ((start - startHour * 60) / 60) * hourHeight;
            const block = Math.max(52, ((end - start) / 60) * hourHeight - 8);
            const href = safeHttps(event.htmlLink);
            return (
              <div key={`${event.calendarId}-${event.id}`} className="timeline-event" style={{ top, height: block, background: eventColor(event), color: eventInk(eventColor(event)) }}>
                <div className="timeline-copy">
                  <strong>{event.title}</strong>
                  <span>
                    {dateLabel}
                    {event.when ? ` · ${event.when}` : ""}
                  </span>
                  {event.location ? <span>{event.location}</span> : null}
                </div>
                {href ? (
                  <a className="event-more" href={href} target="_blank" rel="noreferrer" aria-label={`Open “${event.title}”`}>
                    ⋮
                  </a>
                ) : (
                  <span className="event-more" aria-hidden="true">
                    ⋮
                  </span>
                )}
              </div>
            );
          })}
          {showNow ? (
            <div className="timeline-now" style={{ top: ((nowMin - startHour * 60) / 60) * hourHeight }}>
              <span />
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function TaskRow({
  task,
  events,
  menuOpen,
  busy,
  onToggleMenu,
  onToggleDone,
  onText,
  onKind,
  onDelete,
  onCalendar,
  onLink,
}: {
  task: Task;
  events: CalendarEvent[];
  menuOpen: boolean;
  busy: boolean;
  onToggleMenu: () => void;
  onToggleDone: () => void;
  onText: (text: string) => void;
  onKind: (kind: TaskKind) => void;
  onDelete: () => void;
  onCalendar: () => void;
  onLink: (eventId: string | null) => void;
}) {
  const linked = Boolean(task.eventId);
  const owned = linked && task.owned !== false;
  const eventHref = safeHttps(task.eventLink);
  return (
    <li className={`task kind-${task.kind}${task.done ? " is-done" : ""}${linked ? " is-linked" : ""}`}>
      {task.kind === "check" ? (
        <input
          type="checkbox"
          checked={task.done}
          onChange={onToggleDone}
          aria-label={`Mark “${task.text}” done`}
        />
      ) : null}
      <InlineEdit
        value={task.text}
        onCommit={onText}
        className="task-text"
        ariaLabel={`Edit “${task.text}”`}
      />
      <div className="row-actions">
        {linked && eventHref ? (
          <a className="mini-btn cal-btn" href={eventHref} target="_blank" rel="noreferrer" title="Open in Google Calendar">
            <CalendarIcon />
            <span className="sr">Open in Google Calendar</span>
          </a>
        ) : (
          <button
            type="button"
            className="mini-btn cal-btn"
            title={owned ? "Remove from Google Calendar" : linked ? "Unlink calendar event" : "Add to Google Calendar"}
            aria-label={owned ? `Remove “${task.text}” from Google Calendar` : linked ? `Unlink “${task.text}”` : `Add “${task.text}” to Google Calendar`}
            onClick={onCalendar}
            disabled={busy}
          >
            <CalendarIcon />
          </button>
        )}
        <div className="menu-root" data-menu-root="">
          <button
            type="button"
            className="mini-btn"
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            aria-label={`Actions for “${task.text}”`}
            onClick={onToggleMenu}
          >
            ···
          </button>
          {menuOpen ? (
            <div className="menu" role="menu">
              {KIND_ORDER.map((kind) => (
                <button
                  key={kind}
                  type="button"
                  role="menuitemradio"
                  aria-checked={task.kind === kind}
                  onClick={() => onKind(kind)}
                >
                  {KIND_NAME[kind]}
                </button>
              ))}
              {owned || !linked ? (
                <button type="button" role="menuitem" onClick={onCalendar} disabled={busy}>
                  {owned ? "Remove from calendar" : "Add to calendar"}
                </button>
              ) : null}
              <p className="menu-label">Link to a calendar event</p>
              {events.length === 0 ? <p className="menu-empty">No events this day</p> : null}
              {events.map((event) => (
                <button
                  key={event.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={task.eventId === event.id}
                  onClick={() => onLink(task.eventId === event.id ? null : event.id)}
                >
                  {event.when} · {event.title}
                </button>
              ))}
              {linked && !owned ? (
                <button type="button" role="menuitem" onClick={() => onLink(null)}>
                  Unlink
                </button>
              ) : null}
              <button type="button" role="menuitem" className="danger" onClick={onDelete}>
                Delete
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </li>
  );
}

const PET_LINES = [
  "Hi. I'm keeping you company.",
  "One small thing is enough.",
  "You don't have to finish it all.",
  "I'm glad you're here.",
  "That was a good one.",
  "Stretch your shoulders.",
  "Tomorrow can have some of this.",
  "I believe you.",
];

function DayPet({ mood, burst }: { mood: "idle" | "cheer" | "meh"; burst: number }) {
  const [line, setLine] = useState<string | null>(null);
  return (
    <div className={`pet-slot is-${mood}`}>
      {line ? (
        <p className="pet-bubble" role="status">
          {line}
        </p>
      ) : null}
      <button
        type="button"
        className="pet"
        aria-expanded={line ? true : false}
        aria-label={line ? `Pet says: ${line}` : "Pet"}
        onClick={(event) => {
          event.stopPropagation();
          setLine((current) => {
            if (current) return null;
            const next = PET_LINES[Math.floor(Math.random() * PET_LINES.length)];
            return next;
          });
        }}
      >
        <PetMark key={burst} mood={mood} />
      </button>
    </div>
  );
}

function DayCard({
  day,
  sections,
  events,
  isToday,
  dateLabel,
  calendarTitle,
  menuId,
  pendingId,
  onToggleMenu,
  onToggleDone,
  onText,
  onKind,
  onDelete,
  onCalendar,
  onLinkTask,
  onDueItems,
  onLinkDue,
  onRename,
  onAddTask,
  onAddSection,
  onDeleteSection,
  face,
  onFlip,
  onPet,
}: {
  day: DayKey;
  sections: Section[];
  events: CalendarEvent[];
  isToday: boolean;
  dateLabel: string;
  calendarTitle: string;
  menuId: string | null;
  pendingId: string | null;
  onToggleMenu: (taskId: string) => void;
  onToggleDone: (sectionId: string, task: Task) => void;
  onText: (sectionId: string, taskId: string, text: string) => void;
  onKind: (sectionId: string, taskId: string, kind: TaskKind) => void;
  onDelete: (sectionId: string, taskId: string) => void;
  onCalendar: (sectionId: string, task: Task) => void;
  onLinkTask: (sectionId: string, task: Task, eventId: string | null) => void;
  onDueItems: (sectionId: string, items: DueItem[]) => void;
  onLinkDue: (sectionId: string, itemId: string, eventId: string | null) => void;
  onRename: (sectionId: string, label: string) => void;
  onAddTask: (sectionId: string, text: string, kind: TaskKind) => void;
  onAddSection: (label: string) => void;
  onDeleteSection: (sectionId: string) => void;
  face: "tasks" | "calendar";
  onFlip: () => void;
  onPet: (mood: "cheer" | "meh") => void;
}) {
  const meta = DAYS.find((item) => item.key === day)!;
  const [heading, setHeading] = useState("");
  const [addingHeading, setAddingHeading] = useState(false);
  const linkedIds = new Set(
    sections.flatMap((section) => [
      ...section.tasks.map((task) => task.eventId),
      ...section.dueItems.map((item) => item.eventId),
    ]).filter((id): id is string => Boolean(id)),
  );
  const unlinked = events.filter((event) => !linkedIds.has(event.id));

  const head = (mode: "tasks" | "calendar") => (
    <h2 className="day-head">
      <DayIcon day={day} />
      <span>{mode === "calendar" ? calendarTitle : meta.name}</span>
      {isToday && mode === "tasks" ? <span className="today-pill">Today</span> : null}
      <button
        type="button"
        className="flip-btn"
        aria-label={mode === "tasks" ? "Show calendar" : "Show tasks"}
        onClick={onFlip}
      >
        <FlipIcon />
      </button>
    </h2>
  );

  return (
    <article
      className={`day-card day-${day}${isToday ? " is-today" : ""} face-${face}`}
      data-slide={day}
      style={{ ["--day" as string]: meta.color, zIndex: sections.some((section) => section.tasks.some((task) => task.id === menuId) || section.dueItems.some((item) => item.id === menuId)) ? 4 : undefined }}
    >
      <div className="flip">
        <div className="flip-inner">
          <div className="flip-face flip-front" inert={face === "calendar" ? true : undefined} aria-hidden={face === "calendar"}>
            {head("tasks")}
        <>
          {sections.map((section) => (
            <section className="block" key={section.id}>
              {section.label === "due" ? (
                <DueList
                  items={section.dueItems}
                  events={events}
                  menuId={menuId}
                  onToggleMenu={onToggleMenu}
                  onChange={(items) => onDueItems(section.id, items)}
                  onLink={(itemId, eventId) => onLinkDue(section.id, itemId, eventId)}
                />
              ) : (
                <div className="section-label named">
                  <InlineEdit
                    value={section.label}
                    ariaLabel="Section name"
                    className="section-name"
                    onCommit={(label) => onRename(section.id, label)}
                  />
                  <button type="button" className="mini-btn section-x" aria-label={`Remove ${section.label}`} onClick={() => onDeleteSection(section.id)}>
                    ×
                  </button>
                </div>
              )}
              <ul className="tasks">
                {section.tasks.map((task) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    events={events}
                    menuOpen={menuId === task.id}
                    busy={pendingId === task.id}
                    onToggleMenu={() => onToggleMenu(task.id)}
                    onToggleDone={() => {
                      onPet(task.done ? "meh" : "cheer");
                      onToggleDone(section.id, task);
                    }}
                    onText={(text) => onText(section.id, task.id, text)}
                    onKind={(kind) => onKind(section.id, task.id, kind)}
                    onDelete={() => onDelete(section.id, task.id)}
                    onCalendar={() => onCalendar(section.id, task)}
                    onLink={(eventId) => onLinkTask(section.id, task, eventId)}
                  />
                ))}
              </ul>
              <AddTask onAdd={(text, kind) => onAddTask(section.id, text, kind)} />
            </section>
          ))}
          <div className="card-tools">
            {addingHeading ? (
              <form
                className="add-row"
                onSubmit={(event) => {
                  event.preventDefault();
                  const label = heading.trim();
                  if (!label) return;
                  onAddSection(label);
                  setHeading("");
                  setAddingHeading(false);
                }}
              >
                <input
                  autoFocus
                  aria-label="New heading"
                  placeholder="Heading"
                  value={heading}
                  onChange={(event) => setHeading(event.target.value)}
                  onBlur={() => {
                    if (!heading.trim()) setAddingHeading(false);
                  }}
                />
              </form>
            ) : (
              <button type="button" className="textish" onClick={() => setAddingHeading(true)}>
                Add heading
              </button>
            )}
          </div>
          {unlinked.length > 0 ? (
            <div className="event-previews">
              {unlinked.map((event) => (
                <EventPreview key={`${event.calendarId}-${event.id}-${event.date}`} event={event} dateLabel={dateLabel} />
              ))}
            </div>
          ) : null}
            </>
          </div>
          <div className="flip-face flip-back" inert={face === "tasks" ? true : undefined} aria-hidden={face === "tasks"}>
            {head("calendar")}
            <DayTimeline events={events} isToday={isToday} dateLabel={dateLabel} />
          </div>
        </div>
      </div>
    </article>
  );
}

function AddTask({ onAdd }: { onAdd: (text: string, kind: TaskKind) => void }) {
  const [text, setText] = useState("");
  const [kind, setKind] = useState<TaskKind>("check");
  return (
    <form
      className="add-row"
      onSubmit={(event) => {
        event.preventDefault();
        const next = text.trim();
        if (!next) return;
        onAdd(next, kind);
        setText("");
      }}
    >
      <button
        type="button"
        className={`kind-toggle kind-${kind}`}
        aria-label={`Style: ${KIND_NAME[kind]}. Change style`}
        onClick={() => setKind((current) => nextKind(current))}
      >
        {kind === "check" ? <span className="fake-box" /> : <span className="fake-dot" />}
      </button>
      <input
        aria-label="Add a task"
        placeholder={kind === "check" ? "add task..." : "Add a line"}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
    </form>
  );
}

function CalendarSheet({
  open,
  clientId,
  envId,
  connected,
  accountLabel,
  showEvents,
  busy,
  error,
  onClose,
  onClientId,
  onShowEvents,
  onConnect,
  onSync,
  onDisconnect,
  onReset,
}: {
  open: boolean;
  clientId: string;
  envId: string;
  connected: boolean;
  accountLabel?: string;
  showEvents: boolean;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onClientId: (value: string) => void;
  onShowEvents: (value: boolean) => void;
  onConnect: () => void;
  onSync: () => void;
  onDisconnect: () => void;
  onReset: () => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);
  const origin = window.location.origin;
  const active = clientId.trim() || envId;

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.querySelector<HTMLElement>("input")?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!open) return null;

  async function copyOrigin() {
    try {
      await navigator.clipboard.writeText(origin);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="sheet-backdrop" onMouseDown={onClose}>
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="calendar-title"
        ref={panelRef}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="sheet-head">
          <h2 id="calendar-title">Google</h2>
          <button type="button" className="mini-btn sheet-x" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        <p className="hint">
          Sign in with Google to put that account’s calendar on the board. A task can also be added as an all-day event.
        </p>
        <label className="field">
          <span>OAuth client ID</span>
          <input
            value={clientId}
            onChange={(event) => onClientId(event.target.value)}
            placeholder={envId || "123456.apps.googleusercontent.com"}
            autoComplete="off"
            spellCheck={false}
          />
        </label>
        {envId && !clientId.trim() ? <p className="hint">Using the client ID from your .env file.</p> : null}
        {!validClientId(active) ? (
          <p className="hint">Paste a Web client ID. It ends in .apps.googleusercontent.com.</p>
        ) : null}
        <div className="origin-row">
          <div>
            <div className="origin-label">Authorized JavaScript origin and redirect URI</div>
            <code>{origin}</code>
          </div>
          <button type="button" className="ghost" onClick={() => void copyOrigin()}>
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
        <ol className="steps">
          <li>In Google Cloud, enable the Google Calendar API.</li>
          <li>Create an OAuth client of type Web application.</li>
          <li>Add the address above as both an Authorized JavaScript origin and an Authorized redirect URI, then connect.</li>
          <li>
            If Google shows 403 access_denied, open Audience for this project, leave the app in Testing, and add the same Google account you use in the popup as a test user.
          </li>
        </ol>
        <p className="hint">
          <a href="https://console.cloud.google.com/apis/library/calendar-json.googleapis.com" target="_blank" rel="noreferrer">
            Open the Calendar API in Google Cloud
          </a>
        </p>
        <label className="check-row">
          <input type="checkbox" checked={showEvents} onChange={(event) => onShowEvents(event.target.checked)} />
          <span>Show calendar events on the board</span>
        </label>
        {error ? <p className="error-text">{error}</p> : null}
        {connected ? <p className="ok-text">Signed in{accountLabel ? ` as ${accountLabel}` : ""}.</p> : null}
        <div className="sheet-actions">
          {connected ? (
            <>
              <button type="button" className="primary" onClick={onSync} disabled={busy}>
                {busy ? "Syncing…" : "Sync this week"}
              </button>
              <button type="button" className="ghost" onClick={onDisconnect}>
                Sign out
              </button>
            </>
          ) : (
            <button type="button" className="google-signin" onClick={onConnect} disabled={busy || !validClientId(active)}>
              <GoogleMark />
              {busy ? "Waiting for Google…" : "Sign in with Google"}
            </button>
          )}
        </div>
        <p className="phone-hint">On your phone, open the browser menu and choose Add to Home Screen.</p>
        <button type="button" className="textish danger-text" onClick={onReset}>
          Reset this week to the sample
        </button>
      </div>
    </div>
  );
}

function monthCells(year: number, month: number): Date[] {
  const first = new Date(year, month, 1);
  const lead = (first.getDay() + 6) % 7;
  const start = new Date(year, month, 1 - lead);
  return Array.from({ length: 42 }, (_, index) => addDays(start, index));
}

function CalendarView({
  token,
  calendars,
  enabled,
  onToggle,
  onClose,
  onSignIn,
  onUnauthorized,
}: {
  token: string | null;
  calendars: GoogleCalendar[];
  enabled: Record<string, boolean>;
  onToggle: (id: string) => void;
  onClose: () => void;
  onSignIn: () => void;
  onUnauthorized: () => void;
}) {
  const todayIso = isoDate(new Date());
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selected, setSelected] = useState(todayIso);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const calendarKey = calendars.map((calendar) => calendar.id).join("\n");

  useEffect(() => {
    if (!token) {
      setEvents([]);
      setStatus("idle");
      return;
    }
    let cancel = false;
    setStatus("loading");
    const source =
      calendars.length > 0
        ? calendars
        : null;
    const run = source ? Promise.resolve(source) : listCalendars(token);
    run
      .then((list) => listMonthEvents(token, year, month, list))
      .then((next) => {
        if (cancel) return;
        setEvents(next);
        setStatus("idle");
        setError(null);
      })
      .catch((reason: unknown) => {
        if (cancel) return;
        setStatus("error");
        setError(reason instanceof Error ? reason.message : "Couldn’t load calendars.");
        if (reason instanceof CalendarError && reason.status === 401) {
          setError("Calendar session expired. Connect again.");
          onUnauthorized();
        }
      });
    return () => {
      cancel = true;
    };
  }, [token, year, month, calendarKey, calendars]);

  const cells = monthCells(year, month);
  const shown = events.filter((event) => enabled[event.calendarId] !== false);
  const selectedEvents = shown.filter((event) => event.date === selected);
  const label = cursor.toLocaleDateString(undefined, { month: "long", year: "numeric" });

  return (
    <div className="sheet-backdrop cal-view-backdrop" onMouseDown={onClose}>
      <div
        className="cal-view"
        role="dialog"
        aria-modal="true"
        aria-label="Calendar"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="sheet-head">
          <button type="button" className="ghost" onClick={onClose}>
            Back
          </button>
          <h2>{label}</h2>
          <div className="cal-nav">
            <button type="button" className="icon-btn" aria-label="Previous month" onClick={() => setCursor(new Date(year, month - 1, 1))}>
              <Chevron dir="left" />
            </button>
            <button type="button" className="icon-btn" aria-label="Next month" onClick={() => setCursor(new Date(year, month + 1, 1))}>
              <Chevron dir="right" />
            </button>
          </div>
        </div>
        {!token ? (
          <div className="cal-empty">
            <p>Sign in to see every calendar on this Google account.</p>
            <button type="button" className="google-signin" onClick={onSignIn}>
              <GoogleMark />
              Sign in with Google
            </button>
          </div>
        ) : (
          <>
            <div className="cal-chips" aria-label="Calendars">
              {calendars.map((calendar) => {
                const on = enabled[calendar.id] !== false;
                return (
                  <button
                    key={calendar.id}
                    type="button"
                    className={`cal-chip${on ? " is-on" : ""}`}
                    aria-pressed={on}
                    onClick={() => onToggle(calendar.id)}
                  >
                    <i style={{ background: themeEventColor(calendar.id) }} />
                    {calendar.name}
                  </button>
                );
              })}
            </div>
            {error ? <p className="error-text">{error}</p> : null}
            {status === "loading" ? <p className="hint">Loading calendars…</p> : null}
            <div className="month">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((name) => (
                <div key={name} className="month-dow">
                  {name}
                </div>
              ))}
              {cells.map((date) => {
                const iso = isoDate(date);
                const inMonth = date.getMonth() === month;
                const dayEvents = shown.filter((event) => event.date === iso);
                return (
                  <button
                    key={iso}
                    type="button"
                    className={`month-day${inMonth ? "" : " is-out"}${iso === selected ? " is-selected" : ""}${iso === todayIso ? " is-today" : ""}`}
                    onClick={() => setSelected(iso)}
                  >
                    <span>{date.getDate()}</span>
                    <span className="month-dots">
                      {dayEvents.slice(0, 3).map((event) => (
                        <i key={`${event.calendarId}-${event.id}`} style={{ background: eventColor(event) }} />
                      ))}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="month-agenda">
              <h3>
                {parseISODate(selected).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}
              </h3>
              {selectedEvents.length === 0 ? <p className="hint">Nothing scheduled.</p> : null}
              <ul>
                {selectedEvents.map((event) => {
                  const href = safeHttps(event.htmlLink);
                  const body = (
                    <>
                      <i style={{ background: eventColor(event) }} />
                      <span>
                        <strong>{event.title}</strong>
                        <em>
                          {event.when}
                          {event.calendarName ? ` · ${event.calendarName}` : ""}
                        </em>
                      </span>
                    </>
                  );
                  return (
                    <li key={`${event.calendarId}-${event.id}-${event.date}`}>
                      {href ? (
                        <a href={href} target="_blank" rel="noreferrer">
                          {body}
                        </a>
                      ) : (
                        <div>{body}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export function App() {
  const [data, setData] = useState<AppData>(() => loadApp());
  const [weekKey, setWeekKey] = useState(() => isoDate(startOfWeek(new Date())));
  const [token, setToken] = useState<string | null>(() => loadSavedToken());
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [calStatus, setCalStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [bootError] = useState(() => takeOAuthError());
  const [calError, setCalError] = useState<string | null>(bootError);
  const [panelOpen, setPanelOpen] = useState(Boolean(bootError));
  const [authBusy, setAuthBusy] = useState(false);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [account, setAccount] = useState<GoogleAccount | null>(null);
  const [appMenu, setAppMenu] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [calendars, setCalendars] = useState<GoogleCalendar[]>([]);
  const [enabled, setEnabled] = useState<Record<string, boolean>>({});
  const boardRef = useRef<HTMLDivElement>(null);
  const [slide, setSlide] = useState<string>("mon");
  const [face, setFace] = useState<"tasks" | "calendar">("tasks");
  const [petMood, setPetMood] = useState<"idle" | "cheer" | "meh">("idle");
  const [petBurst, setPetBurst] = useState(0);
  const petTimer = useRef<number | null>(null);
  const envId = (import.meta.env.VITE_GOOGLE_CLIENT_ID ?? "").trim();
  const week = data.weeks[weekKey] ?? emptyWeek();
  const currentKey = isoDate(startOfWeek(new Date()));
  const today = todayKey(weekKey);
  const client = activeClientId(data);

  useEffect(() => {
    saveApp(data);
  }, [data]);

  const nudgePet = (next: "cheer" | "meh") => {
    if (data.showPet === false) return;
    setPetMood(next);
    setPetBurst((count) => count + 1);
    if (petTimer.current) window.clearTimeout(petTimer.current);
    petTimer.current = window.setTimeout(() => setPetMood("idle"), next === "cheer" ? 900 : 650);
  };

  useEffect(() => () => {
    if (petTimer.current) window.clearTimeout(petTimer.current);
  }, []);

  useEffect(() => {
    const apply = () => {
      document.documentElement.dataset.theme = resolveTheme(data.theme);
    };
    apply();
    if (data.theme !== "auto") return;
    const id = window.setInterval(apply, 30_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") apply();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [data.theme]);

  useEffect(() => {
    if (!token) {
      setAccount(null);
      return;
    }
    let cancel = false;
    fetchGoogleAccount(token)
      .then((next) => {
        if (!cancel) setAccount(next);
      })
      .catch(() => {
        if (!cancel) setAccount(null);
      });
    return () => {
      cancel = true;
    };
  }, [token]);

  useEffect(() => {
    if (!menuId) return;
    const close = (event: MouseEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest("[data-menu-root]")) return;
      setMenuId(null);
    };
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, [menuId]);

  useEffect(() => {
    if (!token || !data.showEvents) {
      setEvents([]);
      if (!token) setCalStatus("idle");
      return;
    }
    let cancel = false;
    setCalStatus("loading");
    loadWeek(token, weekKey)
      .then((next) => {
        if (cancel) return;
        setCalendars(next.calendars);
        setEnabled((current) => {
          const merged = { ...current };
          for (const calendar of next.calendars) {
            if (!(calendar.id in merged)) merged[calendar.id] = calendar.selected;
          }
          return merged;
        });
        setEvents(next.events);
        setCalStatus("ready");
        setCalError(next.warning ?? null);
      })
      .catch((error: unknown) => {
        if (cancel) return;
        setCalStatus("error");
        setCalError(error instanceof Error ? error.message : "Couldn’t sync calendar.");
        if (error instanceof CalendarError && error.status === 401) setToken(null);
      });
    return () => {
      cancel = true;
    };
  }, [token, weekKey, data.showEvents]);

  useEffect(() => {
    const board = boardRef.current;
    if (!board) return;
    let frame = 0;
    const pick = () => {
      const cards = [...board.querySelectorAll<HTMLElement>("[data-slide]")];
      const origin = board.getBoundingClientRect().left + 14;
      let bestId = cards[0]?.dataset.slide ?? "mon";
      let best = Number.POSITIVE_INFINITY;
      for (const card of cards) {
        const dist = Math.abs(card.getBoundingClientRect().left - origin);
        if (dist < best) {
          best = dist;
          bestId = card.dataset.slide ?? bestId;
        }
      }
      setSlide(bestId);
    };
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(pick);
    };
    board.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      board.removeEventListener("scroll", onScroll);
    };
  }, [weekKey]);

  useEffect(() => {
    const board = boardRef.current;
    if (!board || !window.matchMedia("(max-width: 680px)").matches) return;
    const id = today ?? "mon";
    const target = board.querySelector<HTMLElement>(`[data-slide="${id}"]`);
    if (!target) return;
    const left =
      board.scrollLeft + target.getBoundingClientRect().left - board.getBoundingClientRect().left - 14;
    board.scrollTo({ left, behavior: "auto" });
    setSlide(id);
  }, [weekKey, today]);

  function scrollToSlide(id: string) {
    const board = boardRef.current;
    const target = board?.querySelector<HTMLElement>(`[data-slide="${id}"]`);
    if (!board || !target) return;
    const left =
      board.scrollLeft + target.getBoundingClientRect().left - board.getBoundingClientRect().left - 14;
    board.scrollTo({ left, behavior: "smooth" });
  }

  function updateWeek(recipe: (week: WeekData) => WeekData) {
    setData((prev) => patchWeek(prev, weekKey, recipe));
  }

  function updateSection(day: DayKey, sectionId: string, recipe: (section: Section) => Section) {
    updateWeek((current) => ({
      ...current,
      days: {
        ...current.days,
        [day]: current.days[day].map((section) => (section.id === sectionId ? recipe(section) : section)),
      },
    }));
  }

  async function handleCalendar(day: DayKey, sectionId: string, task: Task) {
    setMenuId(null);
    if (!token) {
      setCalError("Connect Google Calendar to put this task on your calendar.");
      setPanelOpen(true);
      return;
    }
    setPendingId(task.id);
    setCalError(null);
    try {
      if (task.eventId && task.owned === false) {
        updateSection(day, sectionId, (section) => ({
          ...section,
          tasks: section.tasks.map((item) =>
            item.id === task.id ? { ...item, eventId: undefined, eventLink: undefined, owned: undefined } : item,
          ),
        }));
        return;
      }
      if (task.eventId) {
        await deleteEvent(token, task.eventId);
        const removed = task.eventId;
        updateSection(day, sectionId, (section) => ({
          ...section,
          tasks: section.tasks.map((item) =>
            item.id === task.id ? { ...item, eventId: undefined, eventLink: undefined, owned: undefined } : item,
          ),
        }));
        setEvents((prev) => prev.filter((event) => event.id !== removed));
      } else {
        const created = await createAllDayEvent(token, task.text, dateForDay(weekKey, day));
        updateSection(day, sectionId, (section) => ({
          ...section,
          tasks: section.tasks.map((item) =>
            item.id === task.id ? { ...item, eventId: created.id, eventLink: created.htmlLink, owned: true } : item,
          ),
        }));
        setEvents((prev) => [
          ...prev,
          {
            id: created.id,
            calendarId: "primary",
            calendarName: calendars.find((calendar) => calendar.primary)?.name || "Primary",
            color: calendars.find((calendar) => calendar.primary)?.color || "#7aa7d9",
            title: task.text,
            day,
            date: dateForDay(weekKey, day),
            when: "all day",
            htmlLink: created.htmlLink,
            sort: parseISODate(dateForDay(weekKey, day)).getTime(),
          },
        ]);
      }
    } catch (error) {
      setCalError(error instanceof Error ? error.message : "Calendar update failed.");
      if (error instanceof CalendarError && error.status === 401) setToken(null);
      setPanelOpen(true);
    } finally {
      setPendingId(null);
    }
  }

  async function connect() {
    setAuthBusy(true);
    setCalError(null);
    try {
      const next = await requestAccessToken(client);
      setToken(next);
      setPanelOpen(false);
    } catch (error) {
      setCalError(error instanceof Error ? error.message : "Could not connect.");
    } finally {
      setAuthBusy(false);
    }
  }

  function disconnect() {
    if (token) revokeToken(token);
    else clearSavedToken();
    setToken(null);
    setEvents([]);
    setCalStatus("idle");
  }

  function syncNow() {
    if (!token) return;
    setCalStatus("loading");
    loadWeek(token, weekKey)
      .then((next) => {
        setCalendars(next.calendars);
        setEnabled((current) => {
          const merged = { ...current };
          for (const calendar of next.calendars) {
            if (!(calendar.id in merged)) merged[calendar.id] = calendar.selected;
          }
          return merged;
        });
        setEvents(next.events);
        setCalStatus("ready");
        setCalError(next.warning ?? null);
      })
      .catch((error: unknown) => {
        setCalStatus("error");
        setCalError(error instanceof Error ? error.message : "Couldn’t sync calendar.");
        if (error instanceof CalendarError && error.status === 401) setToken(null);
      });
  }

  function onGoogleClick() {
    if (token || !validClientId(client)) {
      setPanelOpen(true);
      return;
    }
    void connect();
  }

  const closePanel = () => setPanelOpen(false);

  const accountLabel = account?.name || account?.email;

  function linkTask(day: DayKey, sectionId: string, task: Task, eventId: string | null) {
    setMenuId(null);
    if (!eventId && task.eventId && task.owned !== false) {
      void handleCalendar(day, sectionId, task);
      return;
    }
    updateSection(day, sectionId, (section) => ({
      ...section,
      tasks: section.tasks.map((item) =>
        item.id === task.id
          ? { ...item, eventId: eventId ?? undefined, eventLink: undefined, owned: eventId ? false : undefined }
          : item,
      ),
    }));
  }

  const renderDay = (day: (typeof DAYS)[number]) => {
    const dayDate = parseISODate(dateForDay(weekKey, day.key));
    return (
    <DayCard
      key={day.key}
      day={day.key}
      sections={week.days[day.key]}
      events={data.showEvents ? events.filter((event) => event.day === day.key && enabled[event.calendarId] !== false) : []}
      isToday={today === day.key}
      dateLabel={dayDate.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}
      calendarTitle={dayDate.toLocaleDateString(undefined, { weekday: "short", month: "long", day: "numeric" })}
      menuId={menuId}
      pendingId={pendingId}
      onToggleMenu={(taskId) => setMenuId((current) => (current === taskId ? null : taskId))}
      onToggleDone={(sectionId, task) =>
        updateSection(day.key, sectionId, (section) => ({
          ...section,
          tasks: section.tasks.map((item) => (item.id === task.id ? { ...item, done: !item.done } : item)),
        }))
      }
      onText={(sectionId, taskId, text) =>
        updateSection(day.key, sectionId, (section) => ({
          ...section,
          tasks: section.tasks.map((item) => (item.id === taskId ? { ...item, text } : item)),
        }))
      }
      onKind={(sectionId, taskId, kind) => {
        setMenuId(null);
        updateSection(day.key, sectionId, (section) => ({
          ...section,
          tasks: section.tasks.map((item) =>
            item.id === taskId ? { ...item, kind, done: kind === "check" ? item.done : false } : item,
          ),
        }));
      }}
      onDelete={(sectionId, taskId) => {
        setMenuId(null);
        updateSection(day.key, sectionId, (section) => ({
          ...section,
          tasks: section.tasks.filter((item) => item.id !== taskId),
        }));
      }}
      onCalendar={(sectionId, task) => void handleCalendar(day.key, sectionId, task)}
      onLinkTask={(sectionId, task, eventId) => linkTask(day.key, sectionId, task, eventId)}
      onDueItems={(sectionId, items) => updateSection(day.key, sectionId, (section) => ({ ...section, dueItems: items }))}
      onLinkDue={(sectionId, itemId, eventId) => {
        setMenuId(null);
        updateSection(day.key, sectionId, (section) => ({
          ...section,
          dueItems: section.dueItems.map((item) =>
            item.id === itemId ? { ...item, eventId: eventId ?? undefined } : item,
          ),
        }));
      }}
      onRename={(sectionId, label) => updateSection(day.key, sectionId, (section) => ({ ...section, label }))}
      onAddTask={(sectionId, text, kind) =>
        updateSection(day.key, sectionId, (section) => ({
          ...section,
          tasks: [...section.tasks, { id: uid(), text, kind, done: false }],
        }))
      }
      onAddSection={(label) =>
        updateWeek((current) => ({
          ...current,
          days: {
            ...current.days,
            [day.key]: [...current.days[day.key], { id: uid(), label, tasks: [], dueItems: [] }],
          },
        }))
      }
      face={face}
      onFlip={() => setFace((current) => (current === "tasks" ? "calendar" : "tasks"))}
      onPet={nudgePet}
      onDeleteSection={(sectionId) =>
        updateWeek((current) => {
          const next = current.days[day.key].filter((section) => section.id !== sectionId);
          return {
            ...current,
            days: {
              ...current.days,
              [day.key]: next.length > 0 ? next : [{ id: uid(), label: "due", tasks: [], dueItems: [] }],
            },
          };
        })
      }
    />
    );
  };

  return (
    <>
      <div className="atmosphere" aria-hidden="true">
        <div className="clouds">
          <span className="cloud cloud-1" />
          <span className="cloud cloud-2" />
          <span className="cloud cloud-3" />
          <span className="cloud cloud-4" />
        </div>
        <div className="stars" />
      </div>
      <div className="banner" />
      <main className="wrap">
        <header className="topbar">
          <button type="button" className="app-menu-btn" aria-label="Menu" aria-expanded={appMenu} onClick={() => setAppMenu(true)}>
            <MenuIcon />
          </button>
          <div className="date-center">
            <button
              type="button"
              className="icon-btn"
              aria-label="Previous week"
              onClick={() => setWeekKey(isoDate(addDays(parseISODate(weekKey), -7)))}
            >
              <Chevron dir="left" />
            </button>
            <h1>
              <span className="date-full">{formatHeaderDate(weekKey)}</span>
              <span className="date-range">{formatWeekSpan(weekKey)}</span>
            </h1>
            <button
              type="button"
              className="icon-btn"
              aria-label="Next week"
              onClick={() => setWeekKey(isoDate(addDays(parseISODate(weekKey), 7)))}
            >
              <Chevron dir="right" />
            </button>
          </div>
          {token ? (
            <button type="button" className="google-account" onClick={() => setPanelOpen(true)}>
              {account?.picture ? <img src={account.picture} alt="" /> : <GoogleMark />}
              <span>{accountLabel || "Google"}</span>
            </button>
          ) : (
            <button type="button" className="google-signin" onClick={onGoogleClick} disabled={authBusy}>
              <GoogleMark />
              {authBusy ? "Waiting for Google…" : "Sign in with Google"}
            </button>
          )}
        </header>
        {weekKey !== currentKey || calStatus === "loading" ? (
          <div className="date-meta">
            {weekKey !== currentKey ? (
              <button type="button" className="today-jump" onClick={() => setWeekKey(currentKey)}>
                Today
              </button>
            ) : null}
            <span className="sync-note" aria-live="polite">
              {calStatus === "loading" ? "Syncing calendar…" : ""}
            </span>
          </div>
        ) : (
          <span className="sr" aria-live="polite" />
        )}
        {calError && !panelOpen ? <p className="board-error">{calError}</p> : null}
        <nav className="day-pager" aria-label="Days">
          {DAYS.map((day) => (
            <button
              key={day.key}
              type="button"
              className={slide === day.key ? "is-on" : ""}
              style={{ ["--dot" as string]: day.color }}
              aria-current={slide === day.key ? "true" : undefined}
              aria-label={day.name}
              onClick={() => scrollToSlide(day.key)}
            >
              {day.name.slice(0, 2)}
            </button>
          ))}
        </nav>
        <div className="board" ref={boardRef}>
          {DAYS.filter((day) => day.key !== "sat" && day.key !== "sun").map(renderDay)}
          <div className="weekend">{DAYS.filter((day) => day.key === "sat" || day.key === "sun").map(renderDay)}</div>
        </div>
      </main>
      {appMenu ? (
        <div className="sheet-backdrop app-menu-backdrop" onMouseDown={() => setAppMenu(false)}>
          <div className="app-menu" role="dialog" aria-modal="true" aria-label="Menu" onMouseDown={(event) => event.stopPropagation()}>
            <div className="sheet-head">
              <h2>Menu</h2>
              <button type="button" className="mini-btn sheet-x" aria-label="Close" onClick={() => setAppMenu(false)}>
                ×
              </button>
            </div>
            <section>
              <h3>Account</h3>
              {token ? (
                <>
                  <p className="ok-text">Signed in{accountLabel ? ` as ${accountLabel}` : ""}.</p>
                  <button type="button" className="ghost" onClick={() => { disconnect(); }}>
                    Sign out
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="google-signin"
                  disabled={authBusy}
                  onClick={() => {
                    setAppMenu(false);
                    onGoogleClick();
                  }}
                >
                  <GoogleMark />
                  {authBusy ? "Waiting for Google…" : "Sign in with Google"}
                </button>
              )}
            </section>
            <section>
              <h3>Calendar</h3>
              <button
                type="button"
                className="ghost menu-cal"
                onClick={() => {
                  setAppMenu(false);
                  setCalendarOpen(true);
                }}
              >
                Open calendar
              </button>
            </section>
            <section>
              <h3>Theme</h3>
              <div className="theme-row">
                {THEMES.map((theme) => (
                  <button
                    key={theme.id}
                    type="button"
                    className={`theme-swatch theme-${theme.id}${data.theme === theme.id ? " is-on" : ""}`}
                    aria-pressed={data.theme === theme.id}
                    onClick={() => setData((prev) => ({ ...prev, theme: theme.id as ThemeId }))}
                  >
                    {theme.label}
                  </button>
                ))}
              </div>
              {data.theme === "auto" ? (
                <p className="hint">Sunrise from 6am to 6pm, then Midnight. Right now: {themeForTime() === "sunrise" ? "Sunrise" : "Midnight"}.</p>
              ) : null}
            </section>
            <section>
              <h3>Pet</h3>
              <label className="setting-row">
                <span>Show the pet</span>
                <input
                  type="checkbox"
                  checked={data.showPet !== false}
                  onChange={(event) => setData((prev) => ({ ...prev, showPet: event.target.checked }))}
                />
              </label>
              <p className="hint">It sits in the corner of the screen, cheers when you check a task, and talks when you tap it.</p>
            </section>
          </div>
        </div>
      ) : null}
      {calendarOpen ? (
        <CalendarView
          token={token}
          calendars={calendars}
          enabled={enabled}
          onToggle={(id) => setEnabled((current) => ({ ...current, [id]: current[id] === false }))}
          onClose={() => setCalendarOpen(false)}
          onSignIn={() => {
            setCalendarOpen(false);
            onGoogleClick();
          }}
          onUnauthorized={() => setToken(null)}
        />
      ) : null}
      <CalendarSheet
        open={panelOpen}
        clientId={data.clientId}
        envId={envId}
        connected={Boolean(token)}
        accountLabel={accountLabel}
        showEvents={data.showEvents}
        busy={authBusy || calStatus === "loading"}
        error={calError}
        onClose={closePanel}
        onClientId={(value) => setData((prev) => ({ ...prev, clientId: value }))}
        onShowEvents={(value) => setData((prev) => ({ ...prev, showEvents: value }))}
        onConnect={() => void connect()}
        onSync={syncNow}
        onDisconnect={disconnect}
        onReset={() => {
          if (!window.confirm("Replace this week’s tasks with the sample board?")) return;
          updateWeek(() => seedWeek());
        }}
      />
      {data.showPet !== false ? <DayPet mood={petMood} burst={petBurst} /> : null}
    </>
  );
}

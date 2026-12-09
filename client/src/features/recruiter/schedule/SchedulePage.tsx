import { useMemo, useState, useEffect, useCallback } from "react";
import { useTranslation } from "react-i18next";
import {
  getCalendarSlots,
  createAvailabilityWindow,
  type CalendarSlot,
} from "../../../services/interview.service";

type EventType = "interview" | "meeting" | "deadline" | "task";

type ScheduleEvent = {
  id: string;
  date: string;
  time?: string;
  durationMin?: number;
  title: string;
  candidate?: string;
  role?: string;
  type: EventType;
};

function isoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

function endOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0);
}

function daysInMonthGrid(d: Date): Date[] {
  const first = startOfMonth(d);
  const last = endOfMonth(d);
  const startDow = (first.getDay() + 6) % 7;
  const cells: Date[] = [];
  for (let i = 0; i < startDow; i++) {
    cells.push(new Date(first.getFullYear(), first.getMonth(), i - startDow + 1));
  }
  for (let i = 1; i <= last.getDate(); i++) {
    cells.push(new Date(first.getFullYear(), first.getMonth(), i));
  }
  while (cells.length % 7 !== 0) {
    const lastCell = cells[cells.length - 1];
    const next = new Date(lastCell);
    next.setDate(lastCell.getDate() + 1);
    cells.push(next);
  }
  return cells;
}

function mapSlotToEvent(slot: CalendarSlot): ScheduleEvent {
  const d = new Date(slot.scheduledAt);
  const time = d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", hour12: false });
  return {
    id: slot.id,
    date: isoDate(d),
    time,
    durationMin: slot.durationMinutes,
    title: slot.jobTitle,
    candidate: slot.candidateName,
    type: "interview",
  };
}

function PlusIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}
function ChevronIcon({ dir }: { dir: "left" | "right" }) {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {dir === "left" ? <polyline points="15 6 9 12 15 18" /> : <polyline points="9 6 15 12 9 18" />}
    </svg>
  );
}
function ClockIcon() {
  return (
    <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" />
    </svg>
  );
}
function UsersIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M16 20v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1" />
      <circle cx="9.5" cy="8" r="3.5" />
      <path d="M20 20v-1a3.5 3.5 0 0 0-2.5-3.36" />
    </svg>
  );
}
function XIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  );
}

interface AvailabilityFormState {
  timezone: string;
  useWeekday: boolean;
  weekday: string;
  specificDate: string;
  startHour: string;
  startMinute: string;
  endHour: string;
  endMinute: string;
  slotMinutes: string;
  format: string;
}

const DEFAULT_FORM: AvailabilityFormState = {
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  useWeekday: true,
  weekday: "0",
  specificDate: "",
  startHour: "09",
  startMinute: "00",
  endHour: "17",
  endMinute: "00",
  slotMinutes: "30",
  format: "video_call",
};

export default function SchedulePage() {
  const { t } = useTranslation();
  const today = useMemo(() => new Date(), []);
  const [cursor, setCursor] = useState<Date>(startOfMonth(today));
  const [selected, setSelected] = useState<Date>(today);

  const [events, setEvents] = useState<ScheduleEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showAvailPanel, setShowAvailPanel] = useState(false);
  const [availForm, setAvailForm] = useState<AvailabilityFormState>(DEFAULT_FORM);
  const [savingAvail, setSavingAvail] = useState(false);
  const [availSaved, setAvailSaved] = useState(false);
  const [availError, setAvailError] = useState<string | null>(null);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const from = isoDate(startOfMonth(cursor));
      const to = isoDate(endOfMonth(cursor));
      const slots = await getCalendarSlots(from, to);
      setEvents(slots.map(mapSlotToEvent));
    } catch {
      setError(t("schedule.errors.loadFailed"));
    } finally {
      setLoading(false);
    }
  }, [cursor, t]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  const eventsByDate = useMemo(() => {
    const map: Record<string, ScheduleEvent[]> = {};
    for (const e of events) {
      (map[e.date] ||= []).push(e);
    }
    return map;
  }, [events]);

  const cells = useMemo(() => daysInMonthGrid(cursor), [cursor]);
  const selectedKey = isoDate(selected);
  const selectedEvents = eventsByDate[selectedKey] || [];

  const totals = useMemo(() => {
    const todayKey = isoDate(today);
    const nowMinutes = today.getHours() * 60 + today.getMinutes();
    const todayEvents = events.filter((e) => e.date === todayKey);
    const interviews = todayEvents.filter((e) => e.type === "interview").length;
    const completed = todayEvents.filter((e) => {
      if (!e.time) return false;
      const [h, m] = e.time.split(":").map(Number);
      return h * 60 + m + (e.durationMin || 0) <= nowMinutes;
    }).length;
    return { total: todayEvents.length, interviews, completed };
  }, [events, today]);

  const nextUp = useMemo(() => {
    const todayKey = isoDate(today);
    return events.find((e) => e.date >= todayKey);
  }, [events, today]);

  const DOW_KEYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
  const MONTH_KEYS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

  const monthLabel = `${t(`schedule.months.${MONTH_KEYS[cursor.getMonth()]}`)} ${cursor.getFullYear()}`;

  const TYPE_LABEL: Record<EventType, string> = {
    interview: t("schedule.typeInterview"),
    meeting: t("schedule.typeMeeting"),
    deadline: t("schedule.typeDeadline"),
    task: t("schedule.typeTask"),
  };

  function updateForm(key: keyof AvailabilityFormState, value: string | boolean) {
    setAvailForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleAvailSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSavingAvail(true);
    setAvailSaved(false);
    setAvailError(null);
    try {
      const startMinute = parseInt(availForm.startHour, 10) * 60 + parseInt(availForm.startMinute, 10);
      const endMinute = parseInt(availForm.endHour, 10) * 60 + parseInt(availForm.endMinute, 10);
      await createAvailabilityWindow({
        weekday: availForm.useWeekday ? parseInt(availForm.weekday, 10) : undefined,
        specificDate: !availForm.useWeekday && availForm.specificDate ? availForm.specificDate : undefined,
        startMinute,
        endMinute,
        slotMinutes: availForm.slotMinutes ? parseInt(availForm.slotMinutes, 10) : 30,
        timezone: availForm.timezone,
        format: availForm.format || undefined,
      });
      setAvailSaved(true);
      setAvailForm(DEFAULT_FORM);
    } catch (err) {
      const msg = err instanceof Error ? err.message : t("schedule.errors.saveFailed");
      setAvailError(msg);
    } finally {
      setSavingAvail(false);
    }
  }

  return (
    <section className="page rec-sched">
      <header className="rec-sched-hero">
        <div>
          <p className="rec-sched-eyebrow">{t("schedule.pageTitle")}</p>
          <h1 className="rec-sched-title">{t("schedule.pageSubtitle")}</h1>
          <p className="rec-sched-subtitle">{t("schedule.pageDesc")}</p>
        </div>
        <button
          type="button"
          className="rec-sched-btn rec-sched-btn--primary"
          onClick={() => { setShowAvailPanel(true); setAvailSaved(false); }}
        >
          <PlusIcon />
          <span>{t("schedule.availability.add")}</span>
        </button>
      </header>

      {error !== null && (
        <div className="rec-sched-error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => loadEvents()}>{t("common.retry")}</button>
        </div>
      )}

      {showAvailPanel && (
        <div className="rec-sched-avail-panel" role="region" aria-label={t("schedule.availability.title")}>
          <header className="rec-sched-avail-head">
            <h2 className="rec-sched-avail-title">{t("schedule.availability.title")}</h2>
            <button
              type="button"
              className="rec-sched-icon-btn"
              aria-label={t("common.close")}
              onClick={() => setShowAvailPanel(false)}
            >
              <XIcon />
            </button>
          </header>
          <form className="rec-sched-avail-form" onSubmit={handleAvailSubmit}>
            <div className="rec-sched-avail-field">
              <label htmlFor="avail-tz">{t("schedule.availability.timezone")}</label>
              <input
                id="avail-tz"
                type="text"
                className="rec-sched-avail-input"
                value={availForm.timezone}
                onChange={(e) => updateForm("timezone", e.target.value)}
                required
              />
            </div>

            <div className="rec-sched-avail-field">
              <span>{t("schedule.availability.weekday")}</span>
              <div className="rec-sched-avail-toggle">
                <label>
                  <input
                    type="radio"
                    name="avail-mode"
                    checked={availForm.useWeekday}
                    onChange={() => updateForm("useWeekday", true)}
                  />
                  {t("schedule.availability.weekday")}
                </label>
                <label>
                  <input
                    type="radio"
                    name="avail-mode"
                    checked={!availForm.useWeekday}
                    onChange={() => updateForm("useWeekday", false)}
                  />
                  {t("schedule.availability.specificDate")}
                </label>
              </div>
              {availForm.useWeekday ? (
                <select
                  id="avail-weekday"
                  className="rec-sched-avail-input"
                  value={availForm.weekday}
                  onChange={(e) => updateForm("weekday", e.target.value)}
                >
                  {DOW_KEYS.map((d, i) => (
                    <option key={d} value={String(i)}>{t(`schedule.days.${d}`)}</option>
                  ))}
                </select>
              ) : (
                <input
                  id="avail-date"
                  type="date"
                  className="rec-sched-avail-input"
                  value={availForm.specificDate}
                  onChange={(e) => updateForm("specificDate", e.target.value)}
                  required={!availForm.useWeekday}
                />
              )}
            </div>

            <div className="rec-sched-avail-field">
              <label>{t("schedule.availability.timeRange")}</label>
              <div className="rec-sched-avail-time-row">
                <input
                  type="number"
                  className="rec-sched-avail-input rec-sched-avail-input--sm"
                  min="0"
                  max="23"
                  value={availForm.startHour}
                  onChange={(e) => updateForm("startHour", e.target.value.padStart(2, "0"))}
                  aria-label="Start hour"
                />
                <span>:</span>
                <input
                  type="number"
                  className="rec-sched-avail-input rec-sched-avail-input--sm"
                  min="0"
                  max="59"
                  step="5"
                  value={availForm.startMinute}
                  onChange={(e) => updateForm("startMinute", e.target.value.padStart(2, "0"))}
                  aria-label="Start minute"
                />
                <span className="rec-sched-avail-sep">—</span>
                <input
                  type="number"
                  className="rec-sched-avail-input rec-sched-avail-input--sm"
                  min="0"
                  max="23"
                  value={availForm.endHour}
                  onChange={(e) => updateForm("endHour", e.target.value.padStart(2, "0"))}
                  aria-label="End hour"
                />
                <span>:</span>
                <input
                  type="number"
                  className="rec-sched-avail-input rec-sched-avail-input--sm"
                  min="0"
                  max="59"
                  step="5"
                  value={availForm.endMinute}
                  onChange={(e) => updateForm("endMinute", e.target.value.padStart(2, "0"))}
                  aria-label="End minute"
                />
              </div>
            </div>

            <div className="rec-sched-avail-field">
              <label htmlFor="avail-slot">{t("schedule.availability.slotLength")}</label>
              <input
                id="avail-slot"
                type="number"
                className="rec-sched-avail-input rec-sched-avail-input--sm"
                min="15"
                max="120"
                step="15"
                value={availForm.slotMinutes}
                onChange={(e) => updateForm("slotMinutes", e.target.value)}
              />
            </div>

            <div className="rec-sched-avail-field">
              <label htmlFor="avail-format">{t("schedule.availability.format")}</label>
              <select
                id="avail-format"
                className="rec-sched-avail-input"
                value={availForm.format}
                onChange={(e) => updateForm("format", e.target.value)}
              >
                <option value="video_call">{t("schedule.typeInterview")}</option>
                <option value="phone_call">{t("schedule.typeMeeting")}</option>
                <option value="in_person">{t("schedule.typeTask")}</option>
              </select>
            </div>

            {availError && (
              <p className="rec-sched-avail-error" role="alert">{availError}</p>
            )}
            {availSaved && (
              <p className="rec-sched-avail-success" role="status">{t("schedule.availability.saved")}</p>
            )}

            <div className="rec-sched-avail-actions">
              <button
                type="button"
                className="rec-sched-btn"
                onClick={() => setShowAvailPanel(false)}
                disabled={savingAvail}
              >
                {t("common.cancel")}
              </button>
              <button
                type="submit"
                className="rec-sched-btn rec-sched-btn--primary"
                disabled={savingAvail}
              >
                {savingAvail ? t("common.loading") : t("common.save")}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="rec-sched-grid">
        <article className="rec-sched-cal" style={loading && events.length === 0 ? { opacity: 0.5, pointerEvents: "none" } : undefined}>
          <header className="rec-sched-cal-head">
            <h2 className="rec-sched-cal-title">{monthLabel}</h2>
            <div className="rec-sched-cal-nav">
              <button
                type="button"
                className="rec-sched-icon-btn"
                aria-label={t("schedule.prevMonth")}
                onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}
              >
                <ChevronIcon dir="left" />
              </button>
              <button
                type="button"
                className="rec-sched-icon-btn"
                aria-label={t("schedule.nextMonth")}
                onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}
              >
                <ChevronIcon dir="right" />
              </button>
            </div>
          </header>

          <div className="rec-sched-cal-dow" aria-hidden="true">
            {DOW_KEYS.map((d) => (
              <span key={d} className="rec-sched-cal-dow-cell">{t(`schedule.days.${d}`)}</span>
            ))}
          </div>

          {loading && events.length === 0 ? (
            <div className="rec-sched-cal-grid rec-sched-cal-skeleton" aria-busy="true">
              {Array.from({ length: 35 }).map((_, i) => (
                <div key={i} className="rec-sched-cal-cell rec-sched-cal-cell--shimmer" />
              ))}
            </div>
          ) : (
            <div className="rec-sched-cal-grid" role="group" aria-label={`${monthLabel} calendar`}>
              {cells.map((d, i) => {
                const inMonth = d.getMonth() === cursor.getMonth();
                const isToday = isoDate(d) === isoDate(today);
                const isSelected = isoDate(d) === selectedKey;
                const dayEvents = eventsByDate[isoDate(d)] || [];
                return (
                  <button
                    type="button"
                    key={i}
                    aria-pressed={isSelected}
                    aria-current={isToday ? "date" : undefined}
                    aria-label={`${d.toDateString()}${dayEvents.length ? ` — ${dayEvents.length} ${t("schedule.events")}` : ""}`}
                    onClick={() => setSelected(d)}
                    className={[
                      "rec-sched-cal-cell",
                      inMonth ? "" : "rec-sched-cal-cell--out",
                      isToday ? "rec-sched-cal-cell--today" : "",
                      isSelected ? "rec-sched-cal-cell--selected" : "",
                    ].filter(Boolean).join(" ")}
                  >
                    <span className="rec-sched-cal-cell-num">{d.getDate()}</span>
                    {dayEvents.length > 0 && (
                      <span className="rec-sched-cal-dots" aria-hidden="true">
                        {dayEvents.slice(0, 3).map((e) => (
                          <span key={e.id} className={`rec-sched-dot rec-sched-dot--${e.type}`} />
                        ))}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </article>

        <aside className="rec-sched-side">
          <article className="rec-sched-card">
            <header className="rec-sched-card-head">
              <h3>{t("schedule.summaryTitle")}</h3>
            </header>
            <ul className="rec-sched-summary">
              <li>
                <span>{t("schedule.summaryMeetings")}</span>
                <strong>{totals.total}</strong>
              </li>
              <li>
                <span>{t("schedule.summaryInterviews")}</span>
                <strong>{totals.interviews}</strong>
              </li>
              <li>
                <span>{t("schedule.summaryCompleted")}</span>
                <strong>{totals.completed}</strong>
              </li>
            </ul>
          </article>

          <article className="rec-sched-card">
            <header className="rec-sched-card-head">
              <h3>{t("schedule.nextUp")}</h3>
            </header>
            {nextUp ? (
              <div className="rec-sched-next">
                <span className="rec-sched-next-icon" aria-hidden="true">
                  <UsersIcon />
                </span>
                <div className="rec-sched-next-body">
                  <strong>{nextUp.title}</strong>
                  {nextUp.candidate && <span>{nextUp.candidate}</span>}
                  {nextUp.role && !nextUp.candidate && <span>{nextUp.role}</span>}
                  <span className="rec-sched-next-time">
                    <ClockIcon /> {nextUp.time || t("schedule.allDay")}
                    {nextUp.date !== isoDate(today) ? ` · ${nextUp.date}` : ""}
                  </span>
                </div>
              </div>
            ) : (
              <p className="rec-sched-empty">{t("schedule.nothingScheduled")}</p>
            )}
          </article>
        </aside>
      </div>

      <article className="rec-sched-card rec-sched-day">
        <header className="rec-sched-card-head">
          <div>
            <span className="rec-sched-eyebrow">{t("schedule.selectedDay")}</span>
            <h3>{selected.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</h3>
          </div>
          <span className="rec-sched-day-count">
            {selectedEvents.length} {selectedEvents.length === 1 ? t("schedule.event") : t("schedule.events")}
          </span>
        </header>
        {selectedEvents.length === 0 ? (
          <p className="rec-sched-empty">{t("schedule.nothingToday")}</p>
        ) : (
          <ul className="rec-sched-events">
            {selectedEvents.map((e) => (
              <li key={e.id} className={`rec-sched-event rec-sched-event--${e.type}`}>
                <span className="rec-sched-event-time">{e.time || "—"}</span>
                <div className="rec-sched-event-body">
                  <strong>{e.title}</strong>
                  <span className="rec-sched-event-meta">
                    {[e.candidate, e.role].filter(Boolean).join(" · ")}
                  </span>
                </div>
                <span className={`rec-sched-event-tag rec-sched-event-tag--${e.type}`}>
                  {TYPE_LABEL[e.type]}
                </span>
              </li>
            ))}
          </ul>
        )}
      </article>
    </section>
  );
}

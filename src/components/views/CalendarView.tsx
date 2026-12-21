"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CalendarDays, CalendarPlus, ChevronLeft, ChevronRight, Plus, Trash2 } from "lucide-react";
import { useApp } from "../AppContext";
import { BottomSheet } from "../ui/BottomSheet";
import { ConfirmSheet } from "../ui/ConfirmSheet";
import { formatDateISO, isHabitScheduledForDate, todayISO } from "@/lib/dates";
import {
  deleteLocalEvent,
  getLocalEvents,
  getLocalHabits,
  getLocalTasks,
  saveLocalEvent,
} from "@/lib/offlineStore";

interface CalendarEvent {
  id: string;
  title: string;
  date: string;
  time: string;
  type: "event" | "birthday" | "deadline" | "reminder";
  recurring: string;
  notes: string;
}

interface TaskDue {
  id: string;
  title: string;
  due_date: string;
  completed: number;
}

export function CalendarView() {
  const { user, requestSync, dataRevision, notify } = useApp();
  const [selectedDate, setSelectedDate] = useState(todayISO());
  const [viewMode, setViewMode] = useState<"month" | "week">("month");
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [tasks, setTasks] = useState<TaskDue[]>([]);
  const [habitReminders, setHabitReminders] = useState<{ id: string; title: string; reminder_time: string }[]>([]);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CalendarEvent | null>(null);

  const [title, setTitle] = useState("");
  const [date, setDate] = useState(todayISO());
  const [time, setTime] = useState("");
  const [type, setType] = useState<"event" | "birthday" | "deadline" | "reminder">("event");
  const [recurring, setRecurring] = useState("none");
  const [notes, setNotes] = useState("");

  const load = useCallback(async () => {
    if (!user?.id) return;
    const [evs, tks, hbs] = await Promise.all([
      getLocalEvents(user.id),
      getLocalTasks(user.id),
      getLocalHabits(user.id, selectedDate),
    ]);
    setEvents(evs as unknown as CalendarEvent[]);
    setTasks(tks as unknown as TaskDue[]);
    setHabitReminders(
      hbs
        .filter((h) => h.reminder_time && isHabitScheduledForDate(h, selectedDate))
        .map((h) => ({ id: h.id, title: h.title, reminder_time: h.reminder_time }))
    );
  }, [user, selectedDate]);

  useEffect(() => {
    const id = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(id);
  }, [load, dataRevision]);

  const [yr, mo] = selectedDate.split("-").map(Number);
  const monthStart = new Date(yr, mo - 1, 1);
  const startWeekday = monthStart.getDay();
  const daysInMonth = new Date(yr, mo, 0).getDate();

  const shiftMonth = (delta: number) => {
    const next = new Date(yr, mo - 1 + delta, 1);
    setSelectedDate(formatDateISO(next));
  };

  const saveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !user?.id) return;
    await saveLocalEvent(user.id, { title: title.trim(), date, time, type, recurring, notes });
    notify("Event saved");
    setTitle("");
    setNotes("");
    setSheetOpen(false);
    requestSync();
    void load();
  };

  const confirmDelete = async () => {
    if (!deleteTarget || !user?.id) return;
    await deleteLocalEvent(user.id, deleteTarget.id);
    notify("Event deleted");
    setDeleteTarget(null);
    requestSync();
    void load();
  };

  const downloadIcs = (ev: CalendarEvent) => {
    const dt = ev.date.replace(/-/g, "");
    const tm = ev.time ? ev.time.replace(":", "") + "00" : "090000";
    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Bloom//Personal Tracker//EN",
      "BEGIN:VEVENT",
      `UID:${ev.id}@bloom`,
      `DTSTART:${dt}T${tm}`,
      `SUMMARY:${ev.title}`,
      `DESCRIPTION:${ev.notes || ev.type}`,
      "BEGIN:VALARM",
      "TRIGGER:-PT15M",
      "ACTION:DISPLAY",
      `DESCRIPTION:${ev.title}`,
      "END:VALARM",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${ev.title.replace(/[^a-z0-9]/gi, "-").toLowerCase()}.ics`;
    a.click();
    URL.revokeObjectURL(url);
    notify("Calendar file downloaded — open to add to your phone calendar");
  };

  const dayEvents = events.filter((ev) => ev.date === selectedDate);
  const dayTasks = tasks.filter((t) => t.due_date === selectedDate);

  // Week dates around selectedDate
  const selDt = new Date(`${selectedDate}T12:00:00`);
  const weekDates = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(selDt);
    d.setDate(selDt.getDate() - selDt.getDay() + i);
    return formatDateISO(d);
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-editorial text-2xl sm:text-3xl font-semibold">Calendar</h1>
          <p className="text-xs text-[var(--fg-muted)]">Events, birthdays, deadlines &amp; reminders</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setDate(selectedDate);
            setSheetOpen(true);
          }}
          className="min-h-[44px] px-4 rounded-2xl bg-[var(--accent)] text-white text-sm font-medium flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          <span>Add Event</span>
        </button>
      </div>

      {/* Month header & view toggle */}
      <div className="card-surface p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Previous month"
              className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center hover:bg-[var(--bg-soft)]"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <h2 className="text-sm font-semibold px-2">
              {monthStart.toLocaleDateString("en-US", { month: "long", year: "numeric" })}
            </h2>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Next month"
              className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center hover:bg-[var(--bg-soft)]"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <div className="flex gap-1 bg-[var(--bg-soft)] p-1 rounded-xl">
            {(["month", "week"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setViewMode(m)}
                className={`px-3 py-1 rounded-lg text-xs font-medium capitalize ${
                  viewMode === m ? "bg-[var(--bg-elevated)] shadow-sm" : "text-[var(--fg-muted)]"
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-[var(--fg-muted)]">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>

        {viewMode === "month" ? (
          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: startWeekday }).map((_, i) => (
              <div key={`pad-${i}`} />
            ))}
            {Array.from({ length: daysInMonth }, (_, i) => {
              const dStr = `${yr}-${String(mo).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`;
              const hasItem =
                events.some((e) => e.date === dStr) || tasks.some((t) => t.due_date === dStr);
              const active = dStr === selectedDate;
              return (
                <button
                  key={dStr}
                  type="button"
                  onClick={() => setSelectedDate(dStr)}
                  className={`min-h-[42px] rounded-xl flex flex-col items-center justify-center text-xs transition ${
                    active
                      ? "bg-[var(--accent)] text-white font-semibold"
                      : "hover:bg-[var(--bg-soft)]"
                  }`}
                >
                  <span>{i + 1}</span>
                  {hasItem && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full mt-0.5 ${
                        active ? "bg-white" : "bg-[var(--accent)]"
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-7 gap-1">
            {weekDates.map((dStr) => {
              const active = dStr === selectedDate;
              const dt = new Date(`${dStr}T12:00:00`);
              return (
                <button
                  key={dStr}
                  type="button"
                  onClick={() => setSelectedDate(dStr)}
                  className={`min-h-[54px] rounded-xl flex flex-col items-center justify-center text-xs ${
                    active ? "bg-[var(--accent)] text-white font-semibold" : "bg-[var(--bg)]"
                  }`}
                >
                  <span>{dt.getDate()}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Selected Day Schedule */}
      <section className="card-surface p-4 space-y-3">
        <div className="flex items-center gap-2">
          <CalendarDays className="w-4 h-4 text-[var(--accent)]" />
          <h2 className="text-sm font-semibold">Schedule for {selectedDate}</h2>
        </div>

        {dayEvents.length === 0 && dayTasks.length === 0 && habitReminders.length === 0 ? (
          <p className="text-xs text-[var(--fg-muted)] py-4 text-center">
            Nothing scheduled on this day yet.
          </p>
        ) : (
          <div className="space-y-2">
            {dayEvents.map((ev) => (
              <div
                key={ev.id}
                className="p-3 rounded-2xl bg-[var(--accent-soft)]/50 border border-[var(--border)] flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                    {ev.type} {ev.recurring !== "none" ? `· ${ev.recurring}` : ""}
                  </span>
                  <p className="text-sm font-semibold truncate">{ev.title}</p>
                  {ev.time && <p className="text-xs text-[var(--fg-muted)]">{ev.time}</p>}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => downloadIcs(ev)}
                    title="Add to Phone Calendar"
                    aria-label="Add to Phone Calendar"
                    className="min-w-[38px] min-h-[38px] rounded-xl flex items-center justify-center text-[var(--accent)] hover:bg-[var(--bg-elevated)]"
                  >
                    <CalendarPlus className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(ev)}
                    aria-label="Delete event"
                    className="min-w-[38px] min-h-[38px] rounded-xl flex items-center justify-center text-[var(--fg-muted)] hover:text-rose-500"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
            {dayTasks.map((t) => (
              <div
                key={t.id}
                className="p-3 rounded-2xl bg-[var(--bg)] border border-[var(--border)] flex items-center justify-between"
              >
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--lavender)]">
                    Task Due
                  </span>
                  <p className={`text-sm font-medium ${t.completed ? "line-through text-[var(--fg-muted)]" : ""}`}>
                    {t.title}
                  </p>
                </div>
              </div>
            ))}
            {habitReminders.map((hr) => (
              <div
                key={hr.id}
                className="p-3 rounded-2xl bg-[var(--sage-soft)]/50 border border-[var(--border)] flex items-center justify-between"
              >
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--sage)]">
                    Habit Reminder · {hr.reminder_time}
                  </span>
                  <p className="text-sm font-medium">{hr.title}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <BottomSheet open={sheetOpen} onClose={() => setSheetOpen(false)} title="Add Calendar Item">
        <form onSubmit={saveEvent} className="space-y-3.5">
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title (e.g. Mom's Birthday, Doctor Visit)"
            className="w-full min-h-[46px] px-4 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full min-h-[46px] px-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
            />
            <input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="w-full min-h-[46px] px-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <select
              value={type}
              onChange={(e) => setType(e.target.value as typeof type)}
              className="w-full min-h-[46px] px-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
            >
              <option value="event">Event</option>
              <option value="birthday">Birthday</option>
              <option value="deadline">Deadline</option>
              <option value="reminder">Reminder</option>
            </select>
            <select
              value={recurring}
              onChange={(e) => setRecurring(e.target.value)}
              className="w-full min-h-[46px] px-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
            >
              <option value="none">One-time</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
              <option value="yearly">Yearly</option>
            </select>
          </div>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional notes..."
            className="w-full p-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
          />
          <button type="submit" className="w-full min-h-[48px] rounded-2xl bg-[var(--accent)] text-white font-semibold text-sm">
            Save Event
          </button>
        </form>
      </BottomSheet>

      <ConfirmSheet
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Delete event?"
        description={`Remove "${deleteTarget?.title}" from your calendar?`}
      />
    </div>
  );
}

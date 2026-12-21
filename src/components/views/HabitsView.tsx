"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Check, CheckCircle2, Edit3, Flame, Plus, Trash2 } from "lucide-react";
import { useApp } from "../AppContext";
import { BottomSheet } from "../ui/BottomSheet";
import { CelebrationBurst } from "../ui/CelebrationBurst";
import { ConfirmSheet } from "../ui/ConfirmSheet";
import { EmptyState } from "../ui/EmptyState";
import { getLastNDays, isHabitScheduledForDate, todayISO } from "@/lib/dates";
import {
  deleteLocalHabit,
  getLocalHabits,
  saveLocalHabit,
  toggleLocalHabit,
} from "@/lib/offlineStore";

interface HabitItem {
  id: string;
  title: string;
  category: string;
  schedule_type: string;
  schedule_days: number[];
  target_per_week: number;
  color: string;
  reminder_time: string;
  completedToday: boolean;
  completedDates: string[];
  currentStreak: number;
  longestStreak: number;
  totalCompletions: number;
}

const CATEGORIES = ["Wellness", "Self-care", "Growth", "Mindfulness", "Study", "Fitness"];
const COLORS = [
  { id: "rose", label: "Dusty Rose", dot: "bg-[#D48C98]" },
  { id: "lavender", label: "Lavender", dot: "bg-[#9B8EC4]" },
  { id: "sage", label: "Muted Sage", dot: "bg-[#7DA48E]" },
  { id: "peach", label: "Soft Peach", dot: "bg-[#E2957E]" },
];
const DAY_LABELS = ["S", "M", "T", "W", "T", "F", "S"];

export function HabitsView() {
  const { user, requestSync, dataRevision, notify } = useApp();
  const [selectedDate, setSelectedDate] = useState(todayISO());
  const [habits, setHabits] = useState<HabitItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<HabitItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<HabitItem | null>(null);
  const [burstKey, setBurstKey] = useState(0);
  const [justCompletedId, setJustCompletedId] = useState<string | null>(null);

  // Form state
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Wellness");
  const [scheduleType, setScheduleType] = useState("daily");
  const [scheduleDays, setScheduleDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [color, setColor] = useState("rose");
  const [reminderTime, setReminderTime] = useState("");
  const [formError, setFormError] = useState("");

  const weekDays = getLastNDays(7, todayISO());
  const last14 = getLastNDays(14, todayISO());

  const load = useCallback(async () => {
    if (!user?.id) return;
    try {
      const list = await getLocalHabits(user.id, selectedDate);
      setHabits(list as unknown as HabitItem[]);
    } finally {
      setLoading(false);
    }
  }, [user, selectedDate]);

  useEffect(() => {
    const id = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(id);
  }, [load, dataRevision]);

  const openNew = () => {
    setEditing(null);
    setTitle("");
    setCategory("Wellness");
    setScheduleType("daily");
    setScheduleDays([0, 1, 2, 3, 4, 5, 6]);
    setColor("rose");
    setReminderTime("");
    setFormError("");
    setSheetOpen(true);
  };

  const openEdit = (h: HabitItem) => {
    setEditing(h);
    setTitle(h.title);
    setCategory(h.category);
    setScheduleType(h.schedule_type);
    setScheduleDays(h.schedule_days);
    setColor(h.color);
    setReminderTime(h.reminder_time || "");
    setFormError("");
    setSheetOpen(true);
  };

  const saveHabit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    if (!user?.id) return;
    const trimmed = title.trim();
    if (!trimmed) {
      setFormError("Please enter a habit name.");
      return;
    }
    if (trimmed.length > 80) {
      setFormError("Habit name must be 80 characters or fewer.");
      return;
    }
    if (
      habits.some(
        (h) => h.title.toLowerCase() === trimmed.toLowerCase() && h.id !== editing?.id
      )
    ) {
      setFormError("You already have a habit with this name.");
      return;
    }
    if (scheduleType !== "daily" && scheduleDays.length === 0) {
      setFormError("Please select at least one day for your schedule.");
      return;
    }
    await saveLocalHabit(user.id, {
      id: editing?.id,
      title: trimmed,
      category,
      schedule_type: scheduleType,
      schedule_days: scheduleDays,
      target_per_week: scheduleType === "daily" ? 7 : scheduleDays.length || 3,
      color,
      reminder_time: reminderTime,
    });
    notify(editing ? "Habit updated" : "Habit saved locally");
    setSheetOpen(false);
    requestSync();
    void load();
  };

  const toggleHabit = async (habitId: string) => {
    if (!user?.id) return;
    const nowDone = await toggleLocalHabit(user.id, habitId, selectedDate);
    if (nowDone) {
      setBurstKey((k) => k + 1);
      setJustCompletedId(habitId);
      setTimeout(() => setJustCompletedId((curr) => (curr === habitId ? null : curr)), 550);
    }
    requestSync();
    void load();
  };

  const confirmDelete = async () => {
    if (!deleteTarget || !user?.id) return;
    await deleteLocalHabit(user.id, deleteTarget.id);
    notify("Habit removed");
    setDeleteTarget(null);
    requestSync();
    void load();
  };

  const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const scheduledHabits = habits.filter((h) => isHabitScheduledForDate(h, selectedDate));
  const offDayHabits = habits.filter((h) => !isHabitScheduledForDate(h, selectedDate));
  const completedCount = scheduledHabits.filter((h) => h.completedToday).length;
  const pct =
    scheduledHabits.length > 0 ? Math.round((completedCount / scheduledHabits.length) * 100) : 0;

  const formatScheduleLabel = (h: HabitItem) => {
    if (h.schedule_type === "daily") return "daily";
    if (Array.isArray(h.schedule_days) && h.schedule_days.length > 0) {
      return [...h.schedule_days]
        .sort((a, b) => a - b)
        .map((d) => DAY_SHORT[d])
        .filter(Boolean)
        .join(", ");
    }
    return h.schedule_type;
  };

  return (
    <div className="space-y-4 animate-stagger">
      <CelebrationBurst burstKey={burstKey} intensity="small" />
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="font-editorial text-2xl sm:text-3xl font-semibold">My Habits</h1>
            <p className="text-xs text-[var(--fg-muted)]">
              {completedCount} of {scheduledHabits.length} scheduled completed ({pct}%)
            </p>
          </div>
          <button
            type="button"
            onClick={openNew}
            className="tap-scale min-h-[44px] px-4 rounded-2xl bg-[var(--accent)] text-white text-sm font-medium flex items-center gap-1.5 shadow-sm hover:opacity-90 transition"
          >
            <Plus className="w-4 h-4" />
            <span>Add Habit</span>
          </button>
        </div>
        {scheduledHabits.length > 0 && (
          <div className="w-full h-2 rounded-full bg-[var(--bg-soft)] overflow-hidden">
            <div
              className="h-full rounded-full bg-[var(--accent)] transition-all duration-500 ease-out"
              style={{ width: `${pct}%` }}
            />
          </div>
        )}
      </div>

      {/* Weekly Calendar Strip */}
      <div className="card-surface p-3 grid grid-cols-7 gap-1">
        {weekDays.map((d) => {
          const dt = new Date(`${d}T12:00:00`);
          const active = d === selectedDate;
          const isToday = d === todayISO();
          return (
            <button
              key={d}
              type="button"
              onClick={() => setSelectedDate(d)}
              className={`tap-scale min-h-[54px] rounded-2xl flex flex-col items-center justify-center gap-0.5 transition ${
                active
                  ? "bg-[var(--accent)] text-white"
                  : "hover:bg-[var(--bg-soft)] text-[var(--fg)]"
              }`}
            >
              <span className={`text-[10px] ${active ? "text-white/80" : "text-[var(--fg-muted)]"}`}>
                {dt.toLocaleDateString("en-US", { weekday: "short" }).slice(0, 2)}
              </span>
              <span className="text-sm font-semibold">{dt.getDate()}</span>
              {isToday && !active && <span className="w-1 h-1 rounded-full bg-[var(--accent)]" />}
            </button>
          );
        })}
      </div>

      {/* Habit List */}
      {loading ? (
        <div className="h-40 rounded-3xl bg-[var(--bg-soft)] animate-pulse" />
      ) : !habits.length ? (
        <EmptyState
          icon={CheckCircle2}
          title="Start your gentle routine"
          description="Create custom daily or weekly habits like drinking water, skincare, reading, or journaling."
          actionLabel="Create First Habit"
          onAction={openNew}
        />
      ) : (
        <div className="space-y-3">
          {scheduledHabits.length === 0 ? (
            <div className="card-surface p-5 text-center space-y-1">
              <p className="text-sm font-semibold">No habits scheduled for this day</p>
              <p className="text-xs text-[var(--fg-muted)]">
                Enjoy your lighter day, or add a habit below.
              </p>
            </div>
          ) : (
            scheduledHabits.map((h) => {
              const doneSet = new Set(h.completedDates);
              const missedLast7 = weekDays.filter(
                (d) => d < todayISO() && isHabitScheduledForDate(h, d) && !doneSet.has(d)
              ).length;
              return (
                <div
                  key={h.id}
                  className={`card-surface p-4 space-y-3 ${
                    justCompletedId === h.id ? "animate-row-complete border-[var(--accent)]/50" : ""
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => toggleHabit(h.id)}
                      className="tap-scale flex-1 min-h-[44px] flex items-center gap-3.5 text-left min-w-0"
                    >
                      <span
                        className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 border-2 transition ${
                          h.completedToday
                            ? "bg-[var(--accent)] border-[var(--accent)] text-white animate-pop"
                            : "border-[var(--fg-muted)]/40"
                        }`}
                      >
                        {h.completedToday && <Check className="w-4 h-4" />}
                      </span>
                      <div className="min-w-0">
                        <p
                          className={`text-base font-semibold truncate ${
                            h.completedToday ? "line-through text-[var(--fg-muted)]" : ""
                          }`}
                        >
                          {h.title}
                        </p>
                        <p className="text-xs text-[var(--fg-muted)]">
                          {h.category} · {formatScheduleLabel(h)}
                          {h.reminder_time ? ` · ${h.reminder_time}` : ""}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-semibold">
                        <Flame className="w-3.5 h-3.5" />
                        {h.currentStreak}
                      </span>
                      <button
                        type="button"
                        onClick={() => openEdit(h)}
                        aria-label={`Edit ${h.title}`}
                        className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[var(--fg-muted)] hover:bg-[var(--bg-soft)]"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(h)}
                        aria-label={`Delete ${h.title}`}
                        className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[var(--fg-muted)] hover:text-rose-500 hover:bg-[var(--bg-soft)]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* 14-day mini completion strip + stats */}
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--border)]/60">
                    <div className="flex items-center gap-1 overflow-hidden">
                      {last14.map((d) => (
                        <span
                          key={d}
                          title={d}
                          className={`w-2.5 h-2.5 rounded-sm ${
                            doneSet.has(d)
                              ? "bg-[var(--accent)]"
                              : isHabitScheduledForDate(h, d)
                              ? "bg-[var(--bg-soft)]"
                              : "bg-[var(--bg-soft)]/40"
                          }`}
                        />
                      ))}
                    </div>
                    <p className="text-[11px] text-[var(--fg-muted)] shrink-0">
                      Best: {h.longestStreak}d · Missed (7d): {missedLast7}
                    </p>
                  </div>
                </div>
              );
            })
          )}

          {offDayHabits.length > 0 && (
            <details className="card-surface p-3.5">
              <summary className="text-xs font-medium text-[var(--fg-muted)] cursor-pointer select-none">
                Not scheduled for this day ({offDayHabits.length})
              </summary>
              <div className="mt-3 space-y-2">
                {offDayHabits.map((h) => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-[var(--bg)] border border-[var(--border)]/60"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate text-[var(--fg-muted)]">{h.title}</p>
                      <p className="text-[11px] text-[var(--fg-muted)]">
                        {h.category} · {formatScheduleLabel(h)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEdit(h)}
                        aria-label={`Edit ${h.title}`}
                        className="min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center text-[var(--fg-muted)] hover:bg-[var(--bg-soft)]"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(h)}
                        aria-label={`Delete ${h.title}`}
                        className="min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center text-[var(--fg-muted)] hover:text-rose-500 hover:bg-[var(--bg-soft)]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </details>
          )}
        </div>
      )}

      {/* Add/Edit Bottom Sheet */}
      <BottomSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={editing ? "Edit Habit" : "New Gentle Habit"}
      >
        <form onSubmit={saveHabit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1">
              Habit Name
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Skincare routine, Read 15 mins"
              className="w-full min-h-[46px] px-4 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full min-h-[46px] px-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1">
                Reminder Time
              </label>
              <input
                type="time"
                value={reminderTime}
                onChange={(e) => setReminderTime(e.target.value)}
                className="w-full min-h-[46px] px-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1.5">
              Schedule
            </label>
            <div className="grid grid-cols-3 gap-2">
              {["daily", "weekly", "custom"].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    setScheduleType(s);
                    if (s === "daily") {
                      setScheduleDays([0, 1, 2, 3, 4, 5, 6]);
                    } else if (scheduleDays.length === 7) {
                      setScheduleDays([]);
                    }
                  }}
                  className={`min-h-[42px] rounded-xl text-xs font-medium capitalize border ${
                    scheduleType === s
                      ? "bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]"
                      : "border-[var(--border)] text-[var(--fg-muted)]"
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
            {scheduleType !== "daily" && (
              <div className="mt-2.5 space-y-1.5">
                <p className="text-[11px] text-[var(--fg-muted)]">
                  Tap the days you want this habit to appear:
                </p>
                <div className="flex justify-between gap-1">
                  {DAY_LABELS.map((lbl, idx) => {
                    const on = scheduleDays.includes(idx);
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() =>
                          setScheduleDays((prev) =>
                            prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx]
                          )
                        }
                        className={`w-10 h-10 rounded-full text-xs font-semibold ${
                          on
                            ? "bg-[var(--accent)] text-white"
                            : "bg-[var(--bg-soft)] text-[var(--fg-muted)]"
                        }`}
                      >
                        {lbl}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1.5">
              Accent Color
            </label>
            <div className="flex gap-2">
              {COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setColor(c.id)}
                  className={`flex-1 min-h-[40px] rounded-xl border flex items-center justify-center gap-1.5 text-xs ${
                    color === c.id ? "border-[var(--accent)] bg-[var(--accent-soft)]" : "border-[var(--border)]"
                  }`}
                >
                  <span className={`w-3 h-3 rounded-full ${c.dot}`} />
                </button>
              ))}
            </div>
          </div>

          {formError && (
            <p className="text-xs text-rose-500 bg-rose-500/10 px-3 py-2 rounded-xl">
              {formError}
            </p>
          )}
          <button
            type="submit"
            className="w-full min-h-[48px] rounded-2xl bg-[var(--accent)] text-white font-semibold text-sm"
          >
            {editing ? "Save Changes" : "Create Habit"}
          </button>
        </form>
      </BottomSheet>

      <ConfirmSheet
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Remove this habit?"
        description={`Are you sure you want to delete "${deleteTarget?.title}" and its completion history?`}
      />
    </div>
  );
}

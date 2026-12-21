"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Check, Clock, Edit3, Plus, Repeat, Sun, Sunrise, Sunset, Moon, Trash2 } from "lucide-react";
import { useApp } from "../AppContext";
import { BottomSheet } from "../ui/BottomSheet";
import { ConfirmSheet } from "../ui/ConfirmSheet";
import { EmptyState } from "../ui/EmptyState";
import { todayISO } from "@/lib/dates";
import {
  deleteLocalRoutine,
  getLocalRoutines,
  reorderLocalRoutines,
  saveLocalRoutine,
  toggleLocalRoutine,
} from "@/lib/offlineStore";

interface RoutineItem {
  id: string;
  period: "morning" | "afternoon" | "evening" | "night";
  title: string;
  time_label: string;
  sort_order: number;
  is_recurring: boolean;
  completedToday: boolean;
  weeklyConsistency: number;
}

const PERIODS = [
  { id: "morning" as const, label: "Morning", icon: Sunrise },
  { id: "afternoon" as const, label: "Afternoon", icon: Sun },
  { id: "evening" as const, label: "Evening", icon: Sunset },
  { id: "night" as const, label: "Night", icon: Moon },
];

export function RoutineView() {
  const { user, setActiveSection, requestSync, dataRevision, notify } = useApp();
  const [routines, setRoutines] = useState<RoutineItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<RoutineItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RoutineItem | null>(null);

  const [title, setTitle] = useState("");
  const [period, setPeriod] = useState<"morning" | "afternoon" | "evening" | "night">("morning");
  const [timeLabel, setTimeLabel] = useState("08:00");
  const [isRecurring, setIsRecurring] = useState(true);

  const load = useCallback(async () => {
    if (!user?.id) return;
    try {
      const list = await getLocalRoutines(user.id, todayISO());
      setRoutines(list as unknown as RoutineItem[]);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    const id = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(id);
  }, [load, dataRevision]);

  const openNew = (p: "morning" | "afternoon" | "evening" | "night" = "morning") => {
    setEditing(null);
    setTitle("");
    setPeriod(p);
    setTimeLabel(p === "morning" ? "08:00" : p === "afternoon" ? "13:00" : p === "evening" ? "19:30" : "22:00");
    setIsRecurring(true);
    setSheetOpen(true);
  };

  const openEdit = (r: RoutineItem) => {
    setEditing(r);
    setTitle(r.title);
    setPeriod(r.period);
    setTimeLabel(r.time_label);
    setIsRecurring(r.is_recurring);
    setSheetOpen(true);
  };

  const saveRoutine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !user?.id) return;
    await saveLocalRoutine(user.id, {
      id: editing?.id,
      title: title.trim(),
      period,
      time_label: timeLabel,
      is_recurring: isRecurring,
    });
    notify(editing ? "Routine updated" : "Activity added to routine");
    setSheetOpen(false);
    requestSync();
    void load();
  };

  const toggle = async (routineId: string) => {
    if (!user?.id) return;
    await toggleLocalRoutine(user.id, routineId, todayISO());
    requestSync();
    void load();
  };

  const move = async (periodList: RoutineItem[], index: number, dir: -1 | 1) => {
    if (!user?.id) return;
    const target = index + dir;
    if (target < 0 || target >= periodList.length) return;
    const copy = [...periodList];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    await reorderLocalRoutines(user.id, copy.map((c) => c.id));
    requestSync();
    void load();
  };

  const confirmDelete = async () => {
    if (!deleteTarget || !user?.id) return;
    await deleteLocalRoutine(user.id, deleteTarget.id);
    notify("Activity removed");
    setDeleteTarget(null);
    requestSync();
    void load();
  };

  return (
    <div className="space-y-4">
      {/* Mobile Planner Switcher */}
      <div className="lg:hidden grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[var(--bg-soft)]">
        <button
          type="button"
          onClick={() => setActiveSection("tasks")}
          className="min-h-[42px] rounded-xl text-sm font-medium text-[var(--fg-muted)]"
        >
          Tasks
        </button>
        <button
          type="button"
          className="min-h-[42px] rounded-xl text-sm font-medium bg-[var(--bg-elevated)] text-[var(--fg)] shadow-sm"
        >
          Daily Routine
        </button>
      </div>

      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-editorial text-2xl sm:text-3xl font-semibold">Daily Routine</h1>
          <p className="text-xs text-[var(--fg-muted)]">
            {routines.filter((r) => r.completedToday).length} of {routines.length} steps completed today
          </p>
        </div>
        <button
          type="button"
          onClick={() => openNew("morning")}
          className="min-h-[44px] px-4 rounded-2xl bg-[var(--accent)] text-white text-sm font-medium flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          <span>Add Step</span>
        </button>
      </div>

      {loading ? (
        <div className="h-44 rounded-3xl bg-[var(--bg-soft)] animate-pulse" />
      ) : !routines.length ? (
        <EmptyState
          icon={Clock}
          title="Design your ideal day"
          description="Organize your morning, afternoon, evening, and night rituals at your own gentle pace."
          actionLabel="Add Routine Step"
          onAction={() => openNew("morning")}
        />
      ) : (
        <div className="space-y-3">
          {PERIODS.map((p) => {
            const Icon = p.icon;
            const list = routines.filter((r) => r.period === p.id);
            const isCollapsed = collapsed[p.id];
            const done = list.filter((r) => r.completedToday).length;
            return (
              <section key={p.id} className="card-surface p-4">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setCollapsed((c) => ({ ...c, [p.id]: !c[p.id] }))}
                    className="flex items-center gap-2.5 min-h-[40px] text-left"
                  >
                    <div className="w-8 h-8 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="text-sm font-semibold">{p.label} Routine</h2>
                      <p className="text-[11px] text-[var(--fg-muted)]">
                        {done}/{list.length} completed
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => openNew(p.id)}
                    aria-label={`Add ${p.label} activity`}
                    className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[var(--accent)] hover:bg-[var(--bg-soft)]"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                {!isCollapsed && list.length > 0 && (
                  <div className="mt-3 space-y-2 border-l-2 border-[var(--border)] pl-3 ml-4">
                    {list.map((r, idx) => (
                      <div
                        key={r.id}
                        className={`p-3 rounded-2xl border flex items-center justify-between gap-2 transition ${
                          r.completedToday
                            ? "bg-[var(--accent-soft)] border-[var(--accent)]/30"
                            : "bg-[var(--bg)] border-[var(--border)]"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => toggle(r.id)}
                          className="tap-scale flex-1 min-h-[40px] flex items-center gap-3 text-left min-w-0"
                        >
                          <span
                            className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 border transition ${
                              r.completedToday
                                ? "bg-[var(--accent)] border-[var(--accent)] text-white animate-pop"
                                : "border-[var(--fg-muted)]/40"
                            }`}
                          >
                            {r.completedToday && <Check className="w-3.5 h-3.5" />}
                          </span>
                          <div className="min-w-0">
                            <p
                              className={`text-sm font-medium truncate ${
                                r.completedToday ? "line-through text-[var(--fg-muted)]" : ""
                              }`}
                            >
                              {r.title}
                            </p>
                            <p className="text-[11px] text-[var(--fg-muted)] flex items-center gap-1.5">
                              <span>{r.time_label}</span>
                              {r.is_recurring && <Repeat className="w-3 h-3" />}
                              <span>· {r.weeklyConsistency}% 7d</span>
                            </p>
                          </div>
                        </button>

                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => move(list, idx, -1)}
                            disabled={idx === 0}
                            aria-label="Move up"
                            className="min-w-[34px] min-h-[34px] rounded-lg flex items-center justify-center text-[var(--fg-muted)] disabled:opacity-25"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => move(list, idx, 1)}
                            disabled={idx === list.length - 1}
                            aria-label="Move down"
                            className="min-w-[34px] min-h-[34px] rounded-lg flex items-center justify-center text-[var(--fg-muted)] disabled:opacity-25"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(r)}
                            aria-label="Edit step"
                            className="min-w-[34px] min-h-[34px] rounded-lg flex items-center justify-center text-[var(--fg-muted)]"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(r)}
                            aria-label="Delete step"
                            className="min-w-[34px] min-h-[34px] rounded-lg flex items-center justify-center text-[var(--fg-muted)] hover:text-rose-500"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      <BottomSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={editing ? "Edit Routine Step" : "Add Routine Step"}
      >
        <form onSubmit={saveRoutine} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1">
              Activity
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Matcha & sunlight"
              className="w-full min-h-[46px] px-4 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1">
                Time of Day
              </label>
              <select
                value={period}
                onChange={(e) => setPeriod(e.target.value as typeof period)}
                className="w-full min-h-[46px] px-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
              >
                <option value="morning">Morning</option>
                <option value="afternoon">Afternoon</option>
                <option value="evening">Evening</option>
                <option value="night">Night</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1">
                Time
              </label>
              <input
                type="time"
                value={timeLabel}
                onChange={(e) => setTimeLabel(e.target.value)}
                className="w-full min-h-[46px] px-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
              />
            </div>
          </div>
          <label className="flex items-center gap-2.5 p-3 rounded-2xl bg-[var(--bg-soft)] cursor-pointer">
            <input
              type="checkbox"
              checked={isRecurring}
              onChange={(e) => setIsRecurring(e.target.checked)}
              className="w-4 h-4 accent-[var(--accent)]"
            />
            <span className="text-sm">Repeat every day</span>
          </label>
          <button
            type="submit"
            className="w-full min-h-[48px] rounded-2xl bg-[var(--accent)] text-white font-semibold text-sm"
          >
            {editing ? "Save Step" : "Add to Routine"}
          </button>
        </form>
      </BottomSheet>

      <ConfirmSheet
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Remove routine step?"
        description={`Delete "${deleteTarget?.title}" from your routine?`}
      />
    </div>
  );
}

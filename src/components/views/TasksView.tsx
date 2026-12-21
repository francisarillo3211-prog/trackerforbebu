"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertCircle, Check, CheckSquare, Edit3, Plus, Repeat, Trash2 } from "lucide-react";
import { useApp } from "../AppContext";
import { BottomSheet } from "../ui/BottomSheet";
import { CelebrationBurst } from "../ui/CelebrationBurst";
import { ConfirmSheet } from "../ui/ConfirmSheet";
import { EmptyState } from "../ui/EmptyState";
import { todayISO } from "@/lib/dates";
import { deleteLocalTask, getLocalTasks, saveLocalTask } from "@/lib/offlineStore";

interface TaskItem {
  id: string;
  title: string;
  notes: string;
  priority: "low" | "medium" | "high";
  category: string;
  due_date: string;
  due_time: string;
  recurring: "none" | "daily" | "weekly" | "monthly";
  completed: number;
}

const CATEGORIES = ["Personal", "School", "Work", "Family", "Self-care", "Other"];

export function TasksView() {
  const { user, setActiveSection, requestSync, dataRevision, notify } = useApp();
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterCat, setFilterCat] = useState("All");
  const [filterStatus, setFilterStatus] = useState<"active" | "completed" | "all">("active");

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<TaskItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TaskItem | null>(null);
  const [burstKey, setBurstKey] = useState(0);
  const [justCompletedId, setJustCompletedId] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [priority, setPriority] = useState<"low" | "medium" | "high">("medium");
  const [category, setCategory] = useState("Personal");
  const [dueDate, setDueDate] = useState(todayISO());
  const [dueTime, setDueTime] = useState("");
  const [recurring, setRecurring] = useState<"none" | "daily" | "weekly" | "monthly">("none");

  const load = useCallback(async () => {
    if (!user?.id) return;
    try {
      const list = await getLocalTasks(user.id);
      setTasks(list as unknown as TaskItem[]);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    const id = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(id);
  }, [load, dataRevision]);

  const openNew = () => {
    setEditing(null);
    setTitle("");
    setNotes("");
    setPriority("medium");
    setCategory("Personal");
    setDueDate(todayISO());
    setDueTime("");
    setRecurring("none");
    setSheetOpen(true);
  };

  const openEdit = (t: TaskItem) => {
    setEditing(t);
    setTitle(t.title);
    setNotes(t.notes || "");
    setPriority(t.priority);
    setCategory(t.category);
    setDueDate(t.due_date || "");
    setDueTime(t.due_time || "");
    setRecurring(t.recurring || "none");
    setSheetOpen(true);
  };

  const saveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !user?.id) return;
    await saveLocalTask(user.id, {
      id: editing?.id,
      title: title.trim(),
      notes,
      priority,
      category,
      due_date: dueDate,
      due_time: dueTime,
      recurring,
    });
    notify(editing ? "Task updated" : "Task saved locally");
    setSheetOpen(false);
    requestSync();
    void load();
  };

  const toggle = async (t: TaskItem) => {
    if (!user?.id) return;
    const nextDone = t.completed ? 0 : 1;
    await saveLocalTask(user.id, { id: t.id, completed: nextDone });
    if (nextDone === 1) {
      setBurstKey((k) => k + 1);
      setJustCompletedId(t.id);
      setTimeout(() => setJustCompletedId((curr) => (curr === t.id ? null : curr)), 550);
    }
    notify(t.completed ? "Marked active" : "Task completed");
    requestSync();
    void load();
  };

  const confirmDelete = async () => {
    if (!deleteTarget || !user?.id) return;
    await deleteLocalTask(user.id, deleteTarget.id);
    notify("Task deleted");
    setDeleteTarget(null);
    requestSync();
    void load();
  };

  const today = todayISO();
  const filtered = tasks.filter((t) => {
    if (filterCat !== "All" && t.category !== filterCat) return false;
    if (filterStatus === "active" && t.completed === 1) return false;
    if (filterStatus === "completed" && t.completed === 0) return false;
    return true;
  });

  return (
    <div className="space-y-4 animate-stagger">
      <CelebrationBurst burstKey={burstKey} intensity="small" />
      {/* Mobile Planner Switcher */}
      <div className="lg:hidden grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[var(--bg-soft)]">
        <button
          type="button"
          className="min-h-[42px] rounded-xl text-sm font-medium bg-[var(--bg-elevated)] text-[var(--fg)] shadow-sm"
        >
          Tasks
        </button>
        <button
          type="button"
          onClick={() => setActiveSection("routine")}
          className="min-h-[42px] rounded-xl text-sm font-medium text-[var(--fg-muted)]"
        >
          Daily Routine
        </button>
      </div>

      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-editorial text-2xl sm:text-3xl font-semibold">My Tasks</h1>
          <p className="text-xs text-[var(--fg-muted)]">
            {tasks.filter((t) => t.completed === 0).length} active ·{" "}
            {tasks.filter((t) => t.completed === 1).length} completed
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="tap-scale min-h-[44px] px-4 rounded-2xl bg-[var(--accent)] text-white text-sm font-medium flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          <span>New Task</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        {(["active", "completed", "all"] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setFilterStatus(s)}
            className={`min-h-[38px] px-3.5 rounded-full text-xs font-medium capitalize transition ${
              filterStatus === s
                ? "bg-[var(--accent)] text-white"
                : "bg-[var(--bg-elevated)] border border-[var(--border)] text-[var(--fg-muted)]"
            }`}
          >
            {s}
          </button>
        ))}
        <select
          value={filterCat}
          onChange={(e) => setFilterCat(e.target.value)}
          className="min-h-[38px] px-3 rounded-full text-xs font-medium bg-[var(--bg-elevated)] border border-[var(--border)] text-[var(--fg)]"
        >
          <option value="All">All Categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="h-40 rounded-3xl bg-[var(--bg-soft)] animate-pulse" />
      ) : !filtered.length ? (
        <EmptyState
          icon={CheckSquare}
          title="No tasks here"
          description="Add to-dos with priorities, categories, and due dates to keep your mind clear."
          actionLabel="Add a Task"
          onAction={openNew}
        />
      ) : (
        <div className="space-y-2.5">
          {filtered.map((t) => {
            const overdue = Boolean(t.due_date && t.due_date < today && t.completed === 0);
            return (
              <div
                key={t.id}
                className={`card-surface p-3.5 flex items-center justify-between gap-3 ${
                  overdue ? "border-rose-400/50" : ""
                } ${justCompletedId === t.id ? "animate-row-complete border-[var(--accent)]/50" : ""}`}
              >
                <button
                  type="button"
                  onClick={() => toggle(t)}
                  className="tap-scale flex-1 min-h-[44px] flex items-start gap-3 text-left min-w-0"
                >
                  <span
                    className={`w-6 h-6 mt-0.5 rounded-lg flex items-center justify-center shrink-0 border transition ${
                      t.completed
                        ? "bg-[var(--accent)] border-[var(--accent)] text-white animate-pop"
                        : "border-[var(--fg-muted)]/40"
                    }`}
                  >
                    {t.completed === 1 && <Check className="w-4 h-4" />}
                  </span>
                  <div className="min-w-0">
                    <p
                      className={`text-sm font-semibold break-words ${
                        t.completed ? "line-through text-[var(--fg-muted)]" : ""
                      }`}
                    >
                      {t.title}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-[var(--fg-muted)]">
                      <span className="px-2 py-0.5 rounded-full bg-[var(--bg-soft)]">{t.category}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full capitalize ${
                          t.priority === "high"
                            ? "bg-rose-500/15 text-rose-500"
                            : t.priority === "medium"
                            ? "bg-[var(--peach-soft)] text-[var(--fg)]"
                            : "bg-[var(--bg-soft)]"
                        }`}
                      >
                        {t.priority}
                      </span>
                      {t.due_date && (
                        <span className={`flex items-center gap-1 ${overdue ? "text-rose-500 font-semibold" : ""}`}>
                          {overdue && <AlertCircle className="w-3 h-3" />}
                          {t.due_date}
                          {t.due_time ? ` ${t.due_time}` : ""}
                        </span>
                      )}
                      {t.recurring !== "none" && (
                        <span className="flex items-center gap-0.5">
                          <Repeat className="w-3 h-3" /> {t.recurring}
                        </span>
                      )}
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEdit(t)}
                    aria-label="Edit task"
                    className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[var(--fg-muted)] hover:bg-[var(--bg-soft)]"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(t)}
                    aria-label="Delete task"
                    className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[var(--fg-muted)] hover:text-rose-500"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <BottomSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={editing ? "Edit Task" : "New Task"}
      >
        <form onSubmit={saveTask} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1">Title</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="What would you like to get done?"
              className="w-full min-h-[46px] px-4 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1">Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional details..."
              className="w-full p-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1">Category</label>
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
              <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as typeof priority)}
                className="w-full min-h-[46px] px-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1">Due Date</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full min-h-[46px] px-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1">Due Time (optional)</label>
              <input
                type="time"
                value={dueTime}
                onChange={(e) => setDueTime(e.target.value)}
                className="w-full min-h-[46px] px-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1">Repeat</label>
            <select
              value={recurring}
              onChange={(e) => setRecurring(e.target.value as typeof recurring)}
              className="w-full min-h-[46px] px-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
            >
              <option value="none">One-time</option>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </select>
          </div>
          <button
            type="submit"
            className="w-full min-h-[48px] rounded-2xl bg-[var(--accent)] text-white font-semibold text-sm"
          >
            {editing ? "Save Task" : "Add Task"}
          </button>
        </form>
      </BottomSheet>

      <ConfirmSheet
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Delete task?"
        description={`Remove "${deleteTarget?.title}" permanently?`}
      />
    </div>
  );
}

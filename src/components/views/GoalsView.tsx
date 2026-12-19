"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Check, Edit3, Plus, Target, Trash2 } from "lucide-react";
import { useApp } from "../AppContext";
import { BottomSheet } from "../ui/BottomSheet";
import { ConfirmSheet } from "../ui/ConfirmSheet";
import { EmptyState } from "../ui/EmptyState";
import { ProgressRing } from "../ui/ProgressRing";
import { deleteLocalGoal, getLocalGoals, saveLocalGoal } from "@/lib/offlineStore";

interface Milestone {
  id: string;
  title: string;
  done: boolean;
}

interface GoalItem {
  id: string;
  title: string;
  description: string;
  timeframe: "short" | "long" | "monthly" | "yearly";
  deadline: string;
  progress: number;
  milestones: Milestone[];
  completed: boolean;
  completed_at: string;
}

export function GoalsView() {
  const { user, requestSync, dataRevision, notify } = useApp();
  const [goals, setGoals] = useState<GoalItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"active" | "completed">("active");
  const [timeframeFilter, setTimeframeFilter] = useState("all");

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<GoalItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<GoalItem | null>(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [timeframe, setTimeframe] = useState<"short" | "long" | "monthly" | "yearly">("monthly");
  const [deadline, setDeadline] = useState("");
  const [progress, setProgress] = useState(0);
  const [milestonesText, setMilestonesText] = useState("");

  const load = useCallback(async () => {
    if (!user?.id) return;
    try {
      const list = await getLocalGoals(user.id);
      setGoals(list as unknown as GoalItem[]);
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
    setDescription("");
    setTimeframe("monthly");
    setDeadline("");
    setProgress(0);
    setMilestonesText("");
    setSheetOpen(true);
  };

  const openEdit = (g: GoalItem) => {
    setEditing(g);
    setTitle(g.title);
    setDescription(g.description || "");
    setTimeframe(g.timeframe);
    setDeadline(g.deadline || "");
    setProgress(g.progress);
    setMilestonesText(g.milestones.map((m) => m.title).join("\n"));
    setSheetOpen(true);
  };

  const saveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const lines = milestonesText
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);

    const existingMap = new Map((editing?.milestones || []).map((m) => [m.title, m.done]));
    const milestones: Milestone[] = lines.map((line, i) => ({
      id: `${Date.now()}-${i}`,
      title: line,
      done: existingMap.get(line) || false,
    }));

    await saveLocalGoal(user!.id, {
      id: editing?.id,
      title: title.trim(),
      description,
      timeframe,
      deadline,
      progress,
      milestones,
    });
    notify(editing ? "Goal updated" : "Goal created");
    setSheetOpen(false);
    requestSync();
    void load();
  };

  const toggleMilestone = async (g: GoalItem, mId: string) => {
    if (!user?.id) return;
    const nextMilestones = g.milestones.map((m) => (m.id === mId ? { ...m, done: !m.done } : m));
    await saveLocalGoal(user.id, { id: g.id, milestones: nextMilestones });
    requestSync();
    void load();
  };

  const confirmDelete = async () => {
    if (!deleteTarget || !user?.id) return;
    await deleteLocalGoal(user.id, deleteTarget.id);
    notify("Goal deleted");
    setDeleteTarget(null);
    requestSync();
    void load();
  };

  const filtered = goals.filter((g) => {
    if (tab === "active" && g.completed) return false;
    if (tab === "completed" && !g.completed) return false;
    if (timeframeFilter !== "all" && g.timeframe !== timeframeFilter) return false;
    return true;
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-editorial text-2xl sm:text-3xl font-semibold">Goals &amp; Growth</h1>
          <p className="text-xs text-[var(--fg-muted)]">Dream gently, break it into milestones, celebrate every step</p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="min-h-[44px] px-4 rounded-2xl bg-[var(--accent)] text-white text-sm font-medium flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          <span>New Goal</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setTab("active")}
          className={`min-h-[38px] px-4 rounded-full text-xs font-medium ${
            tab === "active"
              ? "bg-[var(--accent)] text-white"
              : "bg-[var(--bg-elevated)] border border-[var(--border)] text-[var(--fg-muted)]"
          }`}
        >
          In Progress ({goals.filter((g) => !g.completed).length})
        </button>
        <button
          type="button"
          onClick={() => setTab("completed")}
          className={`min-h-[38px] px-4 rounded-full text-xs font-medium ${
            tab === "completed"
              ? "bg-[var(--accent)] text-white"
              : "bg-[var(--bg-elevated)] border border-[var(--border)] text-[var(--fg-muted)]"
          }`}
        >
          Achieved ({goals.filter((g) => g.completed).length})
        </button>
        <select
          value={timeframeFilter}
          onChange={(e) => setTimeframeFilter(e.target.value)}
          className="min-h-[38px] px-3 rounded-full text-xs font-medium bg-[var(--bg-elevated)] border border-[var(--border)]"
        >
          <option value="all">All Timeframes</option>
          <option value="short">Short-term</option>
          <option value="monthly">Monthly</option>
          <option value="yearly">Yearly</option>
          <option value="long">Long-term</option>
        </select>
      </div>

      {loading ? (
        <div className="h-40 rounded-3xl bg-[var(--bg-soft)] animate-pulse" />
      ) : !filtered.length ? (
        <EmptyState
          icon={Target}
          title={tab === "completed" ? "Your achieved goals will appear here" : "Set a meaningful goal"}
          description="Track short-term, monthly, yearly, or long-term dreams with milestones."
          actionLabel="Create a Goal"
          onAction={openNew}
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((g) => (
            <div key={g.id} className="card-surface p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-4">
                <ProgressRing percentage={g.progress} size={68} strokeWidth={6} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="inline-block text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] mb-1">
                        {g.timeframe}
                      </span>
                      <h3 className="text-base font-semibold truncate">{g.title}</h3>
                      {g.deadline && (
                        <p className="text-xs text-[var(--fg-muted)]">Target: {g.deadline}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEdit(g)}
                        aria-label="Edit goal"
                        className="min-w-[38px] min-h-[38px] rounded-xl flex items-center justify-center text-[var(--fg-muted)] hover:bg-[var(--bg-soft)]"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(g)}
                        aria-label="Delete goal"
                        className="min-w-[38px] min-h-[38px] rounded-xl flex items-center justify-center text-[var(--fg-muted)] hover:text-rose-500"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {g.description && (
                <p className="text-xs text-[var(--fg-muted)] leading-relaxed">{g.description}</p>
              )}

              {g.milestones.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-[var(--border)]">
                  {g.milestones.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => toggleMilestone(g, m.id)}
                      className="w-full min-h-[38px] flex items-center gap-2.5 text-left text-xs"
                    >
                      <span
                        className={`w-5 h-5 rounded-md flex items-center justify-center border shrink-0 ${
                          m.done
                            ? "bg-[var(--accent)] border-[var(--accent)] text-white"
                            : "border-[var(--fg-muted)]/40"
                        }`}
                      >
                        {m.done && <Check className="w-3 h-3" />}
                      </span>
                      <span className={m.done ? "line-through text-[var(--fg-muted)]" : ""}>
                        {m.title}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <BottomSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={editing ? "Edit Goal" : "New Personal Goal"}
      >
        <form onSubmit={saveGoal} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1">Goal Title</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Read 12 books this year"
              className="w-full min-h-[46px] px-4 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1">Why it matters</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full p-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1">Timeframe</label>
              <select
                value={timeframe}
                onChange={(e) => setTimeframe(e.target.value as typeof timeframe)}
                className="w-full min-h-[46px] px-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
              >
                <option value="short">Short-term</option>
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
                <option value="long">Long-term</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1">Deadline</label>
              <input
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full min-h-[46px] px-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1">
              Milestones (one per line)
            </label>
            <textarea
              rows={3}
              value={milestonesText}
              onChange={(e) => setMilestonesText(e.target.value)}
              placeholder={"Choose 3 books\nRead 15 mins daily\nWrite short notes"}
              className="w-full p-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
            />
          </div>
          {!milestonesText.trim() && (
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-[var(--fg-muted)]">Progress</span>
                <span className="font-semibold">{progress}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={progress}
                onChange={(e) => setProgress(Number(e.target.value))}
                className="w-full accent-[var(--accent)]"
              />
            </div>
          )}
          <button
            type="submit"
            className="w-full min-h-[48px] rounded-2xl bg-[var(--accent)] text-white font-semibold text-sm"
          >
            {editing ? "Save Goal" : "Create Goal"}
          </button>
        </form>
      </BottomSheet>

      <ConfirmSheet
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Delete goal?"
        description={`Remove "${deleteTarget?.title}" and its milestones?`}
      />
    </div>
  );
}

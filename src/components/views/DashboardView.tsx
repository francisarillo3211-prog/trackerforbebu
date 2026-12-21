"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Bell,
  Check,
  CheckCircle2,
  Droplets,
  Flame,
  Heart,
  Moon,
  Plus,
  Smile,
  Sparkles,
  Target,
} from "lucide-react";
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useApp } from "../AppContext";
import { OpenWhenJarCard } from "../OpenWhenJarCard";
import { CelebrationBurst } from "../ui/CelebrationBurst";
import { ProgressRing } from "../ui/ProgressRing";
import { BottomSheet } from "../ui/BottomSheet";
import { getDailyAffirmation, getGreeting, todayISO } from "@/lib/dates";
import {
  getLocalDashboardData,
  saveLocalMood,
  saveLocalTask,
  saveLocalWellness,
  toggleLocalHabit,
} from "@/lib/offlineStore";

interface DashboardData {
  today: string;
  dailyProgressPct: number;
  habits: {
    id: string;
    title: string;
    category: string;
    color: string;
    completedToday: boolean;
    currentStreak: number;
  }[];
  activeTasks: {
    id: string;
    title: string;
    priority: string;
    category: string;
    due_date: string;
    completed: number;
  }[];
  totalActiveTasks: number;
  completedTasksTodayCount: number;
  routinesSummary: { total: number; completed: number };
  wellness: {
    water_ml: number;
    sleep_hours: number;
    sleep_quality: number;
    skincare_am: boolean;
    skincare_pm: boolean;
    self_care_items: string[];
    is_rest_day: boolean;
  };
  moodToday: { mood: string; intensity: number; notes: string } | null;
  goals: { id: string; title: string; progress: number; timeframe: string; completed: number }[];
  upcomingEvents: { id: string; title: string; date: string; time: string; type: string }[];
  weeklyOverview: { date: string; label: string; completed: number; total: number; pct: number }[];
}

const QUICK_MOODS = ["Happy", "Loved", "Calm", "Productive", "Tired", "Stressed"];

export function DashboardView() {
  const { user, setActiveSection, requestSync, dataRevision, notify } = useApp();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [remindersOpen, setRemindersOpen] = useState(false);
  const [burstKey, setBurstKey] = useState(0);
  const [burstIntensity, setBurstIntensity] = useState<"small" | "full">("small");

  const load = useCallback(async () => {
    if (!user?.id) return;
    try {
      const d = await getLocalDashboardData(user.id);
      setData(d as unknown as DashboardData);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    const id = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(id);
  }, [load, dataRevision]);

  const toggleHabit = async (habitId: string) => {
    if (!user?.id) return;
    const nowDone = await toggleLocalHabit(user.id, habitId, todayISO());
    if (nowDone) {
      setBurstIntensity("small");
      setBurstKey((k) => k + 1);
    }
    requestSync();
    void load();
  };

  const toggleTask = async (taskId: string) => {
    if (!user?.id) return;
    await saveLocalTask(user.id, { id: taskId, completed: 1 });
    setBurstIntensity("small");
    setBurstKey((k) => k + 1);
    notify("Task completed");
    requestSync();
    void load();
  };

  const addWater = async (delta: number) => {
    if (!user?.id) return;
    const current = data?.wellness.water_ml || 0;
    await saveLocalWellness(user.id, { date: todayISO(), water_ml: current + delta });
    notify(`+${delta}ml water logged`);
    requestSync();
    void load();
  };

  const quickMood = async (mood: string) => {
    if (!user?.id) return;
    await saveLocalMood(user.id, { date: todayISO(), mood, intensity: 4 });
    notify(`Mood set to ${mood}`);
    requestSync();
    void load();
  };

  const today = new Date();
  const dateLabel = today.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  if (loading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-24 rounded-3xl bg-[var(--bg-soft)]" />
        <div className="h-36 rounded-3xl bg-[var(--bg-soft)]" />
        <div className="h-48 rounded-3xl bg-[var(--bg-soft)]" />
      </div>
    );
  }

  const waterGoal = user?.water_goal_ml || 2000;
  const waterPct = Math.min(100, Math.round(((data?.wellness.water_ml || 0) / waterGoal) * 100));
  const doneHabits = data?.habits.filter((h) => h.completedToday).length || 0;

  return (
    <div className="space-y-4 sm:space-y-5 animate-stagger">
      <CelebrationBurst burstKey={burstKey} intensity={burstIntensity} />
      {/* Top Greeting Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wider text-[var(--fg-muted)]">
            {dateLabel}
          </p>
          <h1 className="font-editorial text-2xl sm:text-3xl font-semibold text-[var(--fg)] truncate mt-0.5">
            {getGreeting()}, {user?.name}
          </h1>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setRemindersOpen(true)}
            aria-label="Upcoming reminders"
            className="relative min-w-[44px] min-h-[44px] rounded-2xl card-surface flex items-center justify-center text-[var(--fg)] hover:opacity-90 transition"
          >
            <Bell className="w-5 h-5" />
            {(data?.upcomingEvents.length || 0) > 0 && (
              <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-[var(--accent)]" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveSection("settings")}
            aria-label="Profile"
            className="w-11 h-11 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] font-semibold flex items-center justify-center overflow-hidden border border-[var(--border)]"
          >
            {user?.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={user.avatar_url} alt={user.name} className="w-full h-full object-cover" />
            ) : (
              user?.name?.charAt(0).toUpperCase() || "B"
            )}
          </button>
        </div>
      </div>

      {/* Daily Progress Ring + Affirmation */}
      <div
        className={`card-surface p-5 flex items-center gap-4 sm:gap-6 transition-all ${
          (data?.dailyProgressPct || 0) === 100 ? "ring-2 ring-[var(--accent)]/40" : ""
        }`}
      >
        <ProgressRing
          percentage={data?.dailyProgressPct || 0}
          size={104}
          strokeWidth={9}
          sublabel={(data?.dailyProgressPct || 0) === 100 ? "all done!" : "today"}
        />
        <div className="min-w-0 flex-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] mb-2">
            <Sparkles className="w-3 h-3" />
            <span>Daily Note</span>
          </div>
          <p className="text-sm text-[var(--fg)] leading-relaxed">
            {user?.daily_affirmation || getDailyAffirmation(todayISO())}
          </p>
          <p className="text-xs text-[var(--fg-muted)] mt-2">
            {doneHabits}/{data?.habits.length || 0} habits · {data?.routinesSummary.completed || 0}/
            {data?.routinesSummary.total || 0} routine steps · {data?.totalActiveTasks || 0} tasks left
          </p>
        </div>
      </div>

      {/* Quick-Add Action Strip */}
      <div className="grid grid-cols-4 gap-2">
        <button
          type="button"
          onClick={() => setActiveSection("habits")}
          className="tap-scale card-surface min-h-[56px] p-2.5 flex flex-col items-center justify-center gap-1 text-xs font-medium hover:bg-[var(--bg-soft)] transition"
        >
          <Plus className="w-4 h-4 text-[var(--accent)]" />
          <span className="truncate max-w-full">Habit</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveSection("tasks")}
          className="tap-scale card-surface min-h-[56px] p-2.5 flex flex-col items-center justify-center gap-1 text-xs font-medium hover:bg-[var(--bg-soft)] transition"
        >
          <Plus className="w-4 h-4 text-[var(--lavender)]" />
          <span className="truncate max-w-full">Task</span>
        </button>
        <button
          type="button"
          onClick={() => addWater(250)}
          className="tap-scale card-surface min-h-[56px] p-2.5 flex flex-col items-center justify-center gap-1 text-xs font-medium hover:bg-[var(--bg-soft)] transition"
        >
          <Droplets className="w-4 h-4 text-[var(--sage)]" />
          <span className="truncate max-w-full">+250ml</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveSection("journal")}
          className="tap-scale card-surface min-h-[56px] p-2.5 flex flex-col items-center justify-center gap-1 text-xs font-medium hover:bg-[var(--bg-soft)] transition"
        >
          <Sparkles className="w-4 h-4 text-[var(--peach)]" />
          <span className="truncate max-w-full">Journal</span>
        </button>
      </div>

      {/* Open When... Note Jar */}
      <OpenWhenJarCard />

      {/* A Little Reminder For You */}
      {user?.little_reminder && (
        <div className="rounded-2xl bg-[var(--sage-soft)] border border-[var(--border)] px-4 py-3 flex items-start gap-3">
          <Heart className="w-4 h-4 text-[var(--sage)] shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
              A little reminder for you
            </p>
            <p className="text-sm text-[var(--fg)] mt-0.5">{user.little_reminder}</p>
          </div>
        </div>
      )}

      {/* Main Grid: Habits + Tasks */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Today's Habits */}
        <section className="card-surface p-4 sm:p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[var(--accent)]" />
              <h2 className="text-base font-semibold">Today&apos;s Habits</h2>
            </div>
            <button
              type="button"
              onClick={() => setActiveSection("habits")}
              className="text-xs font-medium text-[var(--accent)] min-h-[36px] px-2"
            >
              See all
            </button>
          </div>

          {!data?.habits.length ? (
            <p className="text-sm text-[var(--fg-muted)] py-4 text-center">
              No habits yet. Tap &ldquo;See all&rdquo; to add your first gentle habit.
            </p>
          ) : (
            <div className="space-y-2">
              {data.habits.slice(0, 5).map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => toggleHabit(h.id)}
                  className={`w-full min-h-[48px] px-3.5 py-2.5 rounded-2xl border flex items-center justify-between gap-3 text-left transition ${
                    h.completedToday
                      ? "bg-[var(--accent-soft)] border-[var(--accent)]/30"
                      : "bg-[var(--bg)] border-[var(--border)] hover:bg-[var(--bg-soft)]"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 border transition ${
                        h.completedToday
                          ? "bg-[var(--accent)] border-[var(--accent)] text-white animate-pop"
                          : "border-[var(--fg-muted)]/40"
                      }`}
                    >
                      {h.completedToday && <Check className="w-3.5 h-3.5" />}
                    </span>
                    <span
                      className={`text-sm font-medium truncate ${
                        h.completedToday ? "line-through text-[var(--fg-muted)]" : "text-[var(--fg)]"
                      }`}
                    >
                      {h.title}
                    </span>
                  </div>
                  {h.currentStreak > 0 && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent)] shrink-0">
                      <Flame className="w-3.5 h-3.5" />
                      {h.currentStreak}d
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Remaining Tasks */}
        <section className="card-surface p-4 sm:p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--lavender)]" />
              <h2 className="text-base font-semibold">Remaining Tasks</h2>
            </div>
            <button
              type="button"
              onClick={() => setActiveSection("tasks")}
              className="text-xs font-medium text-[var(--accent)] min-h-[36px] px-2"
            >
              Open Planner
            </button>
          </div>

          {!data?.activeTasks.length ? (
            <p className="text-sm text-[var(--fg-muted)] py-4 text-center">
              All clear for now. Add a task whenever something comes to mind.
            </p>
          ) : (
            <div className="space-y-2">
              {data.activeTasks.slice(0, 5).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => toggleTask(t.id)}
                  className="w-full min-h-[48px] px-3.5 py-2.5 rounded-2xl border border-[var(--border)] bg-[var(--bg)] hover:bg-[var(--bg-soft)] flex items-center justify-between gap-2 text-left transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-5 h-5 rounded-lg border border-[var(--fg-muted)]/40 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{t.title}</p>
                      <p className="text-[11px] text-[var(--fg-muted)]">
                        {t.category}
                        {t.due_date ? ` · ${t.due_date}` : ""}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                      t.priority === "high"
                        ? "bg-rose-500/15 text-rose-500"
                        : t.priority === "medium"
                        ? "bg-[var(--peach-soft)] text-[var(--fg)]"
                        : "bg-[var(--bg-soft)] text-[var(--fg-muted)]"
                    }`}
                  >
                    {t.priority}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Wellness + Mood + Self-Care Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Water Intake */}
        <div className="card-surface p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-[var(--fg-muted)] flex items-center gap-1.5">
              <Droplets className="w-4 h-4 text-[var(--sage)]" />
              Water Intake
            </span>
            <span className="text-xs font-semibold text-[var(--sage)]">{waterPct}%</span>
          </div>
          <p className="text-xl font-bold">
            {data?.wellness.water_ml || 0}{" "}
            <span className="text-xs font-normal text-[var(--fg-muted)]">/ {waterGoal} ml</span>
          </p>
          <div className="w-full h-2 rounded-full bg-[var(--bg-soft)] mt-2.5 overflow-hidden">
            <div
              className="h-full rounded-full bg-[var(--sage)] transition-all duration-300"
              style={{ width: `${waterPct}%` }}
            />
          </div>
          <button
            type="button"
            onClick={() => addWater(250)}
            className="mt-3 min-h-[40px] w-full rounded-xl bg-[var(--sage-soft)] text-xs font-semibold text-[var(--fg)] hover:opacity-90 transition"
          >
            + Add 1 glass (250ml)
          </button>
        </div>

        {/* Sleep Summary */}
        <button
          type="button"
          onClick={() => setActiveSection("wellness")}
          className="card-surface p-4 text-left flex flex-col justify-between hover:bg-[var(--bg-soft)]/40 transition"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-[var(--fg-muted)] flex items-center gap-1.5">
              <Moon className="w-4 h-4 text-[var(--lavender)]" />
              Sleep &amp; Self-Care
            </span>
          </div>
          <p className="text-xl font-bold">
            {data?.wellness.sleep_hours || 0}h{" "}
            <span className="text-xs font-normal text-[var(--fg-muted)]">
              / {user?.sleep_goal_hours || 8}h goal
            </span>
          </p>
          <p className="text-xs text-[var(--fg-muted)] mt-2">
            Skincare: {data?.wellness.skincare_am ? "AM ✓" : "AM ·"}{" "}
            {data?.wellness.skincare_pm ? "PM ✓" : "PM ·"}
          </p>
          <span className="mt-3 text-xs font-medium text-[var(--accent)]">
            Update wellness log →
          </span>
        </button>

        {/* Daily Mood */}
        <div className="card-surface p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-[var(--fg-muted)] flex items-center gap-1.5">
              <Smile className="w-4 h-4 text-[var(--peach)]" />
              Daily Mood
            </span>
            <button
              type="button"
              onClick={() => setActiveSection("mood")}
              className="text-xs text-[var(--accent)] font-medium"
            >
              Journal
            </button>
          </div>
          <p className="text-base font-semibold">
            {data?.moodToday ? `Feeling ${data.moodToday.mood}` : "How are you feeling?"}
          </p>
          <div className="flex flex-wrap gap-1.5 mt-2.5">
            {QUICK_MOODS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => quickMood(m)}
                className={`px-2.5 py-1.5 rounded-full text-[11px] font-medium transition ${
                  data?.moodToday?.mood === m
                    ? "bg-[var(--accent)] text-white"
                    : "bg-[var(--bg-soft)] text-[var(--fg-muted)] hover:text-[var(--fg)]"
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Personal Goals & Weekly Progress Overview */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Personal Goals */}
        <section className="card-surface p-4 sm:p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Target className="w-4 h-4 text-[var(--peach)]" />
              <h2 className="text-base font-semibold">Personal Goals</h2>
            </div>
            <button
              type="button"
              onClick={() => setActiveSection("goals")}
              className="text-xs font-medium text-[var(--accent)] min-h-[36px] px-2"
            >
              Manage
            </button>
          </div>
          {!data?.goals.length ? (
            <p className="text-sm text-[var(--fg-muted)] py-4 text-center">
              Set a personal goal to track your milestones.
            </p>
          ) : (
            <div className="space-y-3">
              {data.goals.map((g) => (
                <div key={g.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium truncate pr-2">{g.title}</span>
                    <span className="text-[var(--fg-muted)] shrink-0">{g.progress}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[var(--bg-soft)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
                      style={{ width: `${g.progress}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Weekly Progress Overview */}
        <section className="card-surface p-4 sm:p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-semibold">Weekly Habit Consistency</h2>
            <button
              type="button"
              onClick={() => setActiveSection("insights")}
              className="text-xs font-medium text-[var(--accent)] min-h-[36px] px-2"
            >
              Insights
            </button>
          </div>
          <div className="h-40 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.weeklyOverview || []}>
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: "var(--fg-muted)" }} axisLine={false} tickLine={false} />
                <YAxis hide domain={[0, 100]} />
                <Tooltip
                  formatter={(value) => [`${value}%`, "Completed"]}
                  contentStyle={{
                    borderRadius: "12px",
                    border: "1px solid var(--border)",
                    backgroundColor: "var(--bg-elevated)",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="pct" fill="var(--accent)" radius={[8, 8, 8, 8]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Upcoming Reminders Sheet */}
      <BottomSheet
        open={remindersOpen}
        onClose={() => setRemindersOpen(false)}
        title="Upcoming Reminders & Events"
      >
        {!data?.upcomingEvents.length ? (
          <p className="text-sm text-[var(--fg-muted)] py-4 text-center">
            No upcoming reminders yet. Add events or birthdays in Calendar.
          </p>
        ) : (
          <div className="space-y-2.5">
            {data.upcomingEvents.map((ev) => (
              <div
                key={ev.id}
                className="p-3.5 rounded-2xl bg-[var(--bg)] border border-[var(--border)] flex items-center justify-between"
              >
                <div>
                  <p className="text-sm font-semibold">{ev.title}</p>
                  <p className="text-xs text-[var(--fg-muted)]">
                    {ev.date} {ev.time ? `at ${ev.time}` : ""} · {ev.type}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
        <button
          type="button"
          onClick={() => {
            setRemindersOpen(false);
            setActiveSection("calendar");
          }}
          className="mt-4 w-full min-h-[44px] rounded-2xl bg-[var(--accent)] text-white text-sm font-medium"
        >
          Open Calendar
        </button>
      </BottomSheet>
    </div>
  );
}

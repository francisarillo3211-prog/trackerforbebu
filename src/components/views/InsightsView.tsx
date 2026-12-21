"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Award, Flame, Heart, Mail, Plus, Sparkles, Trash2 } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useApp } from "../AppContext";
import { BottomSheet } from "../ui/BottomSheet";
import { todayISO } from "@/lib/dates";
import {
  deleteLocalLetter,
  getLocalInsightsData,
  getLocalLettersAndReflections,
  saveLocalLetter,
  saveLocalReflection,
} from "@/lib/offlineStore";

interface InsightsData {
  habitCompletionRate: number;
  currentStreak: number;
  longestStreak: number;
  goalCompletionRate: number;
  totalHabits: number;
  totalCompletedTasks: number;
  weeklyProductivity: { label: string; habitsDone: number; tasksDone: number }[];
  monthlyConsistency: { date: string; pct: number }[];
  moodTrends: { date: string; mood: string; intensity: number }[];
  moodCounts: Record<string, number>;
  wellnessTrends: { date: string; water_ml: number; sleep_hours: number }[];
  achievements: {
    id: string;
    title: string;
    description: string;
    unlocked: boolean;
    progress: number;
    target: number;
  }[];
}

interface Letter {
  id: string;
  title: string;
  content: string;
  unlock_date: string;
  created_at: string;
}

export function InsightsView() {
  const { user, requestSync, dataRevision, notify } = useApp();
  const [data, setData] = useState<InsightsData | null>(null);
  const [letters, setLetters] = useState<Letter[]>([]);
  const [letterOpen, setLetterOpen] = useState(false);
  const [letterTitle, setLetterTitle] = useState("");
  const [letterContent, setLetterContent] = useState("");
  const [letterUnlock, setLetterUnlock] = useState("");

  // Weekly / Monthly reflection
  const [refType, setRefType] = useState<"weekly" | "monthly">("weekly");
  const [refWins, setRefWins] = useState("");
  const [refGratitude, setRefGratitude] = useState("");
  const [refNext, setRefNext] = useState("");
  const [savedReflections, setSavedReflections] = useState<
    { period_type: string; period_key: string; wins: string; gratitude: string; next_focus: string }[]
  >([]);

  const load = useCallback(async () => {
    if (!user?.id) return;
    const [ins, letData] = await Promise.all([
      getLocalInsightsData(user.id),
      getLocalLettersAndReflections(user.id),
    ]);
    setData(ins as unknown as InsightsData);
    setLetters(letData.letters as unknown as Letter[]);
    setSavedReflections(
      letData.reflections as unknown as {
        period_type: string;
        period_key: string;
        wins: string;
        gratitude: string;
        next_focus: string;
      }[]
    );
  }, [user]);

  useEffect(() => {
    const id = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(id);
  }, [load, dataRevision]);

  useEffect(() => {
    const match = savedReflections.find((r) => r.period_type === refType);
    const id = setTimeout(() => {
      setRefWins(match?.wins || "");
      setRefGratitude(match?.gratitude || "");
      setRefNext(match?.next_focus || "");
    }, 0);
    return () => clearTimeout(id);
  }, [refType, savedReflections]);

  const saveLetter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!letterContent.trim() || !user?.id) return;
    await saveLocalLetter(user.id, {
      title: letterTitle || "To my future self",
      content: letterContent,
      unlock_date: letterUnlock,
    });
    notify("Letter saved to your future self");
    setLetterTitle("");
    setLetterContent("");
    setLetterUnlock("");
    setLetterOpen(false);
    requestSync();
    void load();
  };

  const deleteLetter = async (id: string) => {
    if (!user?.id) return;
    await deleteLocalLetter(user.id, id);
    notify("Letter removed");
    requestSync();
    void load();
  };

  const saveReflection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) return;
    const period_key = refType === "monthly" ? todayISO().slice(0, 7) : todayISO();
    await saveLocalReflection(user.id, {
      period_type: refType,
      period_key,
      wins: refWins,
      gratitude: refGratitude,
      next_focus: refNext,
    });
    notify(`${refType === "weekly" ? "Weekly" : "Monthly"} reflection saved`);
    requestSync();
    void load();
  };

  const today = todayISO();

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-editorial text-2xl sm:text-3xl font-semibold">Insights &amp; Reflections</h1>
        <p className="text-xs text-[var(--fg-muted)]">Real progress from your daily habits, wellness, and goals</p>
      </div>

      {/* Top KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="card-surface p-4">
          <p className="text-[11px] text-[var(--fg-muted)]">30d Habit Rate</p>
          <p className="text-2xl font-bold mt-1 text-[var(--accent)]">{data?.habitCompletionRate ?? 0}%</p>
        </div>
        <div className="card-surface p-4">
          <p className="text-[11px] text-[var(--fg-muted)] flex items-center gap-1">
            <Flame className="w-3.5 h-3.5 text-[var(--peach)]" /> Current Streak
          </p>
          <p className="text-2xl font-bold mt-1">{data?.currentStreak ?? 0}d</p>
        </div>
        <div className="card-surface p-4">
          <p className="text-[11px] text-[var(--fg-muted)]">Longest Streak</p>
          <p className="text-2xl font-bold mt-1">{data?.longestStreak ?? 0}d</p>
        </div>
        <div className="card-surface p-4">
          <p className="text-[11px] text-[var(--fg-muted)]">Goal Completion</p>
          <p className="text-2xl font-bold mt-1 text-[var(--sage)]">{data?.goalCompletionRate ?? 0}%</p>
        </div>
      </div>

      {/* Weekly Productivity & Monthly Consistency */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <section className="card-surface p-4">
          <h2 className="text-sm font-semibold mb-3">Weekly Productivity (Habits &amp; Tasks)</h2>
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.weeklyProductivity || []}>
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: "var(--fg-muted)" }} axisLine={false} tickLine={false} />
                <YAxis hide />
                <Tooltip />
                <Bar dataKey="habitsDone" name="Habits" fill="var(--accent)" radius={[6, 6, 0, 0]} />
                <Bar dataKey="tasksDone" name="Tasks" fill="var(--lavender)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="card-surface p-4">
          <h2 className="text-sm font-semibold mb-3">30-Day Habit Consistency (%)</h2>
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.monthlyConsistency || []}>
                <XAxis dataKey="date" hide />
                <YAxis domain={[0, 100]} hide />
                <Tooltip formatter={(v) => [`${v}%`, "Consistency"]} />
                <Area type="monotone" dataKey="pct" stroke="var(--sage)" fill="var(--sage-soft)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Water & Sleep Trends */}
      <section className="card-surface p-4">
        <h2 className="text-sm font-semibold mb-3">Sleep &amp; Water Trends</h2>
        {!data?.wellnessTrends.length ? (
          <p className="text-xs text-[var(--fg-muted)] py-6 text-center">
            Log water and sleep in Wellness to see your personal trends.
          </p>
        ) : (
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.wellnessTrends}>
                <XAxis dataKey="date" tickFormatter={(d) => String(d).slice(5)} tick={{ fontSize: 11, fill: "var(--fg-muted)" }} axisLine={false} tickLine={false} />
                <YAxis hide />
                <Tooltip />
                <Bar dataKey="sleep_hours" name="Sleep (hrs)" fill="var(--lavender)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Achievements & Milestones */}
      <section className="card-surface p-4 space-y-3">
        <h2 className="text-sm font-semibold flex items-center gap-2">
          <Award className="w-4 h-4 text-[var(--accent)]" />
          Personal Achievements
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {(data?.achievements || []).map((a) => (
            <div
              key={a.id}
              className={`p-3.5 rounded-2xl border flex items-center gap-3 ${
                a.unlocked ? "bg-[var(--accent-soft)]/60 border-[var(--accent)]/40" : "bg-[var(--bg)] border-[var(--border)] opacity-75"
              }`}
            >
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  a.unlocked ? "bg-[var(--accent)] text-white" : "bg-[var(--bg-soft)] text-[var(--fg-muted)]"
                }`}
              >
                <Sparkles className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold truncate">{a.title}</p>
                <p className="text-[11px] text-[var(--fg-muted)]">{a.description}</p>
                <p className="text-[10px] font-medium text-[var(--accent)] mt-0.5">
                  {a.unlocked ? "Unlocked ✓" : `${a.progress} / ${a.target}`}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Weekly Reflection & Monthly Self-Review */}
      <section className="card-surface p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Self-Reflection</h2>
          <div className="flex gap-1 bg-[var(--bg-soft)] p-1 rounded-xl">
            {(["weekly", "monthly"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setRefType(t)}
                className={`px-3 py-1 rounded-lg text-xs font-medium capitalize ${
                  refType === t ? "bg-[var(--bg-elevated)] shadow-sm" : "text-[var(--fg-muted)]"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
        <form onSubmit={saveReflection} className="space-y-2.5">
          <input
            type="text"
            value={refWins}
            onChange={(e) => setRefWins(e.target.value)}
            placeholder="Wins I'm proud of..."
            className="w-full min-h-[44px] px-3.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
          />
          <input
            type="text"
            value={refGratitude}
            onChange={(e) => setRefGratitude(e.target.value)}
            placeholder="What brought me peace..."
            className="w-full min-h-[44px] px-3.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
          />
          <input
            type="text"
            value={refNext}
            onChange={(e) => setRefNext(e.target.value)}
            placeholder="Gentle focus for next week/month..."
            className="w-full min-h-[44px] px-3.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
          />
          <button type="submit" className="min-h-[44px] px-5 rounded-xl bg-[var(--accent)] text-white text-xs font-semibold">
            Save {refType === "weekly" ? "Weekly" : "Monthly"} Reflection
          </button>
        </form>
      </section>

      {/* A Letter to Yourself */}
      <section className="card-surface p-4 sm:p-5 space-y-3 bg-[var(--accent-soft)]/30">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-editorial text-xl font-semibold flex items-center gap-2">
              <Mail className="w-4 h-4 text-[var(--accent)]" />
              A Letter to Yourself
            </h2>
            <p className="text-xs text-[var(--fg-muted)]">Write encouraging words for your future self</p>
          </div>
          <button
            type="button"
            onClick={() => setLetterOpen(true)}
            className="min-h-[42px] px-3.5 rounded-2xl bg-[var(--accent)] text-white text-xs font-semibold flex items-center gap-1"
          >
            <Plus className="w-4 h-4" />
            Write
          </button>
        </div>

        {letters.length === 0 ? (
          <p className="text-xs text-[var(--fg-muted)] py-3">
            No letters yet. Leave a kind note for yourself to open on a future day.
          </p>
        ) : (
          <div className="space-y-2.5">
            {letters.map((l) => {
              const locked = Boolean(l.unlock_date && l.unlock_date > today);
              return (
                <div key={l.id} className="p-3.5 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border)]">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold flex items-center gap-1.5">
                        <Heart className="w-3.5 h-3.5 text-[var(--accent)]" />
                        {l.title}
                      </p>
                      <p className="text-[11px] text-[var(--fg-muted)]">
                        Written {l.created_at.slice(0, 10)}
                        {l.unlock_date ? ` · Opens ${l.unlock_date}` : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteLetter(l.id)}
                      aria-label="Delete letter"
                      className="min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center text-[var(--fg-muted)] hover:text-rose-500"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-xs text-[var(--fg)] mt-2 leading-relaxed whitespace-pre-wrap">
                    {locked ? `Sealed until ${l.unlock_date} — something kind awaits you.` : l.content}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <BottomSheet open={letterOpen} onClose={() => setLetterOpen(false)} title="A Letter to Yourself">
        <form onSubmit={saveLetter} className="space-y-3.5">
          <input
            type="text"
            value={letterTitle}
            onChange={(e) => setLetterTitle(e.target.value)}
            placeholder="Title (e.g. For when you need a hug)"
            className="w-full min-h-[46px] px-4 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
          />
          <textarea
            rows={5}
            required
            value={letterContent}
            onChange={(e) => setLetterContent(e.target.value)}
            placeholder="Dear future me..."
            className="w-full p-4 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
          />
          <div>
            <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1">
              Optional Open Date (leave blank to read anytime)
            </label>
            <input
              type="date"
              value={letterUnlock}
              onChange={(e) => setLetterUnlock(e.target.value)}
              className="w-full min-h-[46px] px-4 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
            />
          </div>
          <button type="submit" className="w-full min-h-[48px] rounded-2xl bg-[var(--accent)] text-white font-semibold text-sm">
            Seal Letter
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}

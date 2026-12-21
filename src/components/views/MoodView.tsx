"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Heart, Smile } from "lucide-react";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useApp } from "../AppContext";
import { todayISO } from "@/lib/dates";
import { getLocalMoods, saveLocalMood } from "@/lib/offlineStore";

interface MoodEntry {
  id: string;
  date: string;
  mood: string;
  intensity: number;
  notes: string;
  reflection: string;
}

const MOOD_OPTIONS = [
  { name: "Happy", tone: "bg-amber-100 text-amber-800 border-amber-200" },
  { name: "Loved", tone: "bg-rose-100 text-rose-800 border-rose-200" },
  { name: "Calm", tone: "bg-emerald-100 text-emerald-800 border-emerald-200" },
  { name: "Productive", tone: "bg-violet-100 text-violet-800 border-violet-200" },
  { name: "Tired", tone: "bg-slate-100 text-slate-700 border-slate-200" },
  { name: "Stressed", tone: "bg-orange-100 text-orange-800 border-orange-200" },
  { name: "Sad", tone: "bg-sky-100 text-sky-800 border-sky-200" },
  { name: "Anxious", tone: "bg-purple-100 text-purple-800 border-purple-200" },
  { name: "Overwhelmed", tone: "bg-pink-100 text-pink-800 border-pink-200" },
];

export function MoodView() {
  const { user, requestSync, dataRevision, notify } = useApp();
  const [date, setDate] = useState(todayISO());
  const [moods, setMoods] = useState<MoodEntry[]>([]);
  const [selectedMood, setSelectedMood] = useState("Calm");
  const [intensity, setIntensity] = useState(3);
  const [notes, setNotes] = useState("");
  const [reflection, setReflection] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!user?.id) return;
    const list = (await getLocalMoods(user.id)) as unknown as MoodEntry[];
    setMoods(list);
    const match = list.find((m) => m.date === date);
    if (match) {
      setSelectedMood(match.mood);
      setIntensity(match.intensity);
      setNotes(match.notes || "");
      setReflection(match.reflection || "");
    } else {
      setSelectedMood("Calm");
      setIntensity(3);
      setNotes("");
      setReflection("");
    }
  }, [user, date]);

  useEffect(() => {
    const id = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(id);
  }, [load, dataRevision]);

  const saveMood = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) return;
    setSaving(true);
    try {
      await saveLocalMood(user.id, { date, mood: selectedMood, intensity, notes, reflection });
      notify("Mood check-in saved");
      requestSync();
      void load();
    } finally {
      setSaving(false);
    }
  };

  const chartData = [...moods]
    .slice(0, 14)
    .reverse()
    .map((m) => ({
      date: m.date.slice(5),
      intensity: m.intensity,
      mood: m.mood,
    }));

  // Current month calendar cells
  const [yr, mo] = date.split("-").map(Number);
  const daysInMonth = new Date(yr, mo, 0).getDate();
  const moodMap = new Map(moods.map((m) => [m.date, m]));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-editorial text-2xl sm:text-3xl font-semibold">My Mood</h1>
          <p className="text-xs text-[var(--fg-muted)]">A gentle, private space to check in with yourself</p>
        </div>
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="min-h-[42px] px-3 rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] text-xs font-medium"
        />
      </div>

      <form onSubmit={saveMood} className="card-surface p-4 sm:p-5 space-y-4">
        <div>
          <p className="text-xs font-semibold text-[var(--fg-muted)] mb-2.5 flex items-center gap-1.5">
            <Smile className="w-4 h-4 text-[var(--accent)]" />
            How are you feeling?
          </p>
          <div className="grid grid-cols-3 gap-2">
            {MOOD_OPTIONS.map((m) => {
              const active = selectedMood === m.name;
              return (
                <button
                  key={m.name}
                  type="button"
                  onClick={() => setSelectedMood(m.name)}
                  className={`min-h-[44px] px-2 rounded-2xl text-xs font-semibold border transition ${
                    active
                      ? "bg-[var(--accent)] text-white border-[var(--accent)] shadow-sm"
                      : "bg-[var(--bg)] border-[var(--border)] text-[var(--fg)] hover:bg-[var(--bg-soft)]"
                  }`}
                >
                  {m.name}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="font-medium text-[var(--fg-muted)]">Emotional Intensity</span>
            <span className="font-semibold text-[var(--accent)]">{intensity} / 5</span>
          </div>
          <input
            type="range"
            min={1}
            max={5}
            value={intensity}
            onChange={(e) => setIntensity(Number(e.target.value))}
            className="w-full accent-[var(--accent)]"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1">
            Emotional Notes
          </label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="What is on your heart today?"
            className="w-full p-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1">
            Daily Reflection
          </label>
          <textarea
            rows={2}
            value={reflection}
            onChange={(e) => setReflection(e.target.value)}
            placeholder="One gentle thought or lesson from today..."
            className="w-full p-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full min-h-[48px] rounded-2xl bg-[var(--accent)] text-white text-sm font-semibold hover:opacity-90 transition"
        >
          {saving ? "Saving..." : "Save Mood Check-in"}
        </button>
      </form>

      {/* Mood Trend Chart */}
      <section className="card-surface p-4 sm:p-5">
        <h2 className="text-base font-semibold mb-3 flex items-center gap-2">
          <Heart className="w-4 h-4 text-[var(--accent)]" />
          Emotional Intensity Over Time
        </h2>
        {chartData.length < 2 ? (
          <p className="text-xs text-[var(--fg-muted)] py-6 text-center">
            Log at least 2 days to see your mood trend curve.
          </p>
        ) : (
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: "var(--fg-muted)" }} axisLine={false} tickLine={false} />
                <YAxis domain={[1, 5]} hide />
                <Tooltip
                  formatter={(v) => [`Intensity ${v}/5`, "Mood"]}
                  contentStyle={{
                    borderRadius: "12px",
                    border: "1px solid var(--border)",
                    backgroundColor: "var(--bg-elevated)",
                    fontSize: "12px",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="intensity"
                  stroke="var(--accent)"
                  fill="var(--accent-soft)"
                  strokeWidth={2.5}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Monthly Mood Calendar */}
      <section className="card-surface p-4 sm:p-5">
        <h2 className="text-base font-semibold mb-3">Mood Calendar ({date.slice(0, 7)})</h2>
        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: daysInMonth }, (_, i) => {
            const dStr = `${date.slice(0, 7)}-${String(i + 1).padStart(2, "0")}`;
            const entry = moodMap.get(dStr);
            return (
              <button
                key={dStr}
                type="button"
                onClick={() => setDate(dStr)}
                className={`min-h-[44px] rounded-xl border text-xs flex flex-col items-center justify-center p-1 transition ${
                  dStr === date
                    ? "border-[var(--accent)] bg-[var(--accent-soft)] font-semibold"
                    : "border-[var(--border)] bg-[var(--bg)]"
                }`}
              >
                <span>{i + 1}</span>
                {entry && (
                  <span className="text-[9px] text-[var(--accent)] truncate max-w-full">
                    {entry.mood.slice(0, 4)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}

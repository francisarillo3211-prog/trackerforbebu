"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Check, Droplets, Dumbbell, Heart, Moon, Sparkles, Utensils } from "lucide-react";
import { useApp } from "../AppContext";
import { todayISO } from "@/lib/dates";
import { getLocalWellness, saveLocalWellness } from "@/lib/offlineStore";

interface WellnessLog {
  date: string;
  water_ml: number;
  sleep_hours: number;
  sleep_quality: number;
  exercise_minutes: number;
  exercise_type: string;
  movement_steps: number;
  meals_note: string;
  skincare_am: boolean;
  skincare_pm: boolean;
  self_care_items: string[];
  is_rest_day: boolean;
}

const SELF_CARE_OPTIONS = [
  "Herbal tea",
  "Gentle stretch",
  "Screen-free break",
  "Fresh air walk",
  "Cozy shower / bath",
  "Vitamins taken",
];

export function WellnessView() {
  const { user, requestSync, dataRevision, notify } = useApp();
  const [date, setDate] = useState(todayISO());
  const [sleepInput, setSleepInput] = useState("");
  const [exerciseMinInput, setExerciseMinInput] = useState("");
  const [stepsInput, setStepsInput] = useState("");
  const [log, setLog] = useState<WellnessLog>({
    date: todayISO(),
    water_ml: 0,
    sleep_hours: 0,
    sleep_quality: 3,
    exercise_minutes: 0,
    exercise_type: "",
    movement_steps: 0,
    meals_note: "",
    skincare_am: false,
    skincare_pm: false,
    self_care_items: [],
    is_rest_day: false,
  });

  const load = useCallback(async () => {
    if (!user?.id) return;
    const d = await getLocalWellness(user.id, date);
    if (d.log) {
      const nextLog = d.log as unknown as WellnessLog;
      setLog(nextLog);
      setSleepInput(nextLog.sleep_hours > 0 ? String(nextLog.sleep_hours) : "");
      setExerciseMinInput(nextLog.exercise_minutes > 0 ? String(nextLog.exercise_minutes) : "");
      setStepsInput(nextLog.movement_steps > 0 ? String(nextLog.movement_steps) : "");
    }
  }, [user, date]);

  useEffect(() => {
    const id = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(id);
  }, [load, dataRevision]);

  const savePatch = async (patch: Partial<WellnessLog>, msg?: string) => {
    if (!user?.id) return;
    const next = { ...log, ...patch, date };
    setLog(next);
    await saveLocalWellness(user.id, next);
    if (msg) notify(msg);
    requestSync();
  };

  const toggleSelfCare = (item: string) => {
    const exists = log.self_care_items.includes(item);
    const next = exists
      ? log.self_care_items.filter((i) => i !== item)
      : [...log.self_care_items, item];
    savePatch({ self_care_items: next });
  };

  const waterGoal = user?.water_goal_ml || 2000;
  const waterPct = Math.min(100, Math.round((log.water_ml / waterGoal) * 100));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-editorial text-2xl sm:text-3xl font-semibold">Health &amp; Wellness</h1>
          <p className="text-xs text-[var(--fg-muted)]">Private, optional care for your body and mind</p>
        </div>
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="min-h-[42px] px-3 rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] text-xs font-medium"
        />
      </div>

      {/* Rest Day Toggle */}
      <button
        type="button"
        onClick={() => savePatch({ is_rest_day: !log.is_rest_day }, log.is_rest_day ? "Rest day unmarked" : "Rest day honored")}
        className={`w-full min-h-[52px] px-4 rounded-2xl border flex items-center justify-between transition ${
          log.is_rest_day
            ? "bg-[var(--lavender-soft)] border-[var(--lavender)]"
            : "card-surface"
        }`}
      >
        <div className="flex items-center gap-2.5">
          <Heart className="w-4 h-4 text-[var(--lavender)]" />
          <span className="text-sm font-semibold">Today is a Rest Day</span>
        </div>
        <span className="text-xs font-medium text-[var(--fg-muted)]">
          {log.is_rest_day ? "Active ✓" : "Tap to honor rest"}
        </span>
      </button>

      {/* Water & Sleep */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <section className="card-surface p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Droplets className="w-4 h-4 text-[var(--sage)]" />
              Water Intake
            </h2>
            <span className="text-xs font-semibold text-[var(--sage)]">{waterPct}%</span>
          </div>
          <p className="text-2xl font-bold">
            {log.water_ml} <span className="text-xs font-normal text-[var(--fg-muted)]">/ {waterGoal} ml</span>
          </p>
          <div className="w-full h-2.5 rounded-full bg-[var(--bg-soft)] overflow-hidden">
            <div className="h-full bg-[var(--sage)] transition-all" style={{ width: `${waterPct}%` }} />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => savePatch({ water_ml: log.water_ml + 250 }, "+250ml")}
              className="min-h-[42px] rounded-xl bg-[var(--sage-soft)] text-xs font-semibold"
            >
              +250ml
            </button>
            <button
              type="button"
              onClick={() => savePatch({ water_ml: log.water_ml + 500 }, "+500ml")}
              className="min-h-[42px] rounded-xl bg-[var(--sage-soft)] text-xs font-semibold"
            >
              +500ml
            </button>
            <button
              type="button"
              onClick={() => savePatch({ water_ml: Math.max(0, log.water_ml - 250) })}
              className="min-h-[42px] rounded-xl bg-[var(--bg-soft)] text-xs font-medium text-[var(--fg-muted)]"
            >
              -250ml
            </button>
          </div>
        </section>

        <section className="card-surface p-4 space-y-3">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <Moon className="w-4 h-4 text-[var(--lavender)]" />
            Sleep Tracker
          </h2>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-[var(--fg-muted)] mb-1">Hours Slept</label>
              <input
                type="number"
                inputMode="decimal"
                step="0.5"
                min={0}
                max={24}
                placeholder="0"
                value={sleepInput}
                onChange={(e) => {
                  const val = e.target.value;
                  setSleepInput(val);
                  const parsed = val === "" ? 0 : Math.min(24, Math.max(0, Number(val)));
                  if (!Number.isNaN(parsed)) {
                    setLog((prev) => ({ ...prev, sleep_hours: parsed }));
                  }
                }}
                onBlur={() => {
                  const parsed =
                    sleepInput.trim() === ""
                      ? 0
                      : Math.min(24, Math.max(0, Number(sleepInput) || 0));
                  setSleepInput(parsed > 0 ? String(parsed) : "");
                  void savePatch({ sleep_hours: parsed }, "Sleep saved");
                }}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[var(--fg-muted)] mb-1">Quality (1-5)</label>
              <select
                value={log.sleep_quality}
                onChange={(e) => savePatch({ sleep_quality: Number(e.target.value) }, "Sleep quality saved")}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
              >
                {[1, 2, 3, 4, 5].map((q) => (
                  <option key={q} value={q}>
                    {q} / 5
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>
      </div>

      {/* Skincare & Self-Care */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <section className="card-surface p-4 space-y-3">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[var(--accent)]" />
            Skincare Routine
          </h2>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => savePatch({ skincare_am: !log.skincare_am })}
              className={`min-h-[48px] rounded-2xl border flex items-center justify-center gap-2 text-sm font-medium transition ${
                log.skincare_am
                  ? "bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]"
                  : "border-[var(--border)] bg-[var(--bg)]"
              }`}
            >
              {log.skincare_am && <Check className="w-4 h-4" />}
              Morning AM
            </button>
            <button
              type="button"
              onClick={() => savePatch({ skincare_pm: !log.skincare_pm })}
              className={`min-h-[48px] rounded-2xl border flex items-center justify-center gap-2 text-sm font-medium transition ${
                log.skincare_pm
                  ? "bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]"
                  : "border-[var(--border)] bg-[var(--bg)]"
              }`}
            >
              {log.skincare_pm && <Check className="w-4 h-4" />}
              Evening PM
            </button>
          </div>
        </section>

        <section className="card-surface p-4 space-y-2.5">
          <h2 className="text-sm font-semibold">Self-Care Checklist</h2>
          <div className="flex flex-wrap gap-2">
            {SELF_CARE_OPTIONS.map((item) => {
              const on = log.self_care_items.includes(item);
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => toggleSelfCare(item)}
                  className={`min-h-[38px] px-3 rounded-full text-xs font-medium border transition ${
                    on
                      ? "bg-[var(--accent)] text-white border-[var(--accent)]"
                      : "bg-[var(--bg)] border-[var(--border)] text-[var(--fg-muted)]"
                  }`}
                >
                  {on ? "✓ " : ""}
                  {item}
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Movement & Meals */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <section className="card-surface p-4 space-y-3">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <Dumbbell className="w-4 h-4 text-[var(--peach)]" />
            Exercise &amp; Movement
          </h2>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] text-[var(--fg-muted)] mb-1">Minutes</label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                placeholder="0"
                value={exerciseMinInput}
                onChange={(e) => {
                  const val = e.target.value;
                  setExerciseMinInput(val);
                  const parsed = val === "" ? 0 : Math.max(0, Number(val));
                  if (!Number.isNaN(parsed)) {
                    setLog((prev) => ({ ...prev, exercise_minutes: parsed }));
                  }
                }}
                onBlur={() => {
                  const parsed =
                    exerciseMinInput.trim() === "" ? 0 : Math.max(0, Number(exerciseMinInput) || 0);
                  setExerciseMinInput(parsed > 0 ? String(parsed) : "");
                  void savePatch({ exercise_minutes: parsed }, "Movement saved");
                }}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[var(--fg-muted)] mb-1">Steps</label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                placeholder="0"
                value={stepsInput}
                onChange={(e) => {
                  const val = e.target.value;
                  setStepsInput(val);
                  const parsed = val === "" ? 0 : Math.max(0, Number(val));
                  if (!Number.isNaN(parsed)) {
                    setLog((prev) => ({ ...prev, movement_steps: parsed }));
                  }
                }}
                onBlur={() => {
                  const parsed =
                    stepsInput.trim() === "" ? 0 : Math.max(0, Number(stepsInput) || 0);
                  setStepsInput(parsed > 0 ? String(parsed) : "");
                  void savePatch({ movement_steps: parsed }, "Steps saved");
                }}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
              />
            </div>
          </div>
          <input
            type="text"
            value={log.exercise_type}
            onChange={(e) => setLog({ ...log, exercise_type: e.target.value })}
            onBlur={() => savePatch({ exercise_type: log.exercise_type })}
            placeholder="Activity type (e.g. Pilates, Walking, Yoga)"
            className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm"
          />
        </section>

        <section className="card-surface p-4 space-y-2.5">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <Utensils className="w-4 h-4 text-[var(--sage)]" />
            Meal &amp; Nourishment Notes
          </h2>
          <textarea
            rows={4}
            value={log.meals_note}
            onChange={(e) => setLog({ ...log, meals_note: e.target.value })}
            onBlur={() => savePatch({ meals_note: log.meals_note }, "Meal notes saved")}
            placeholder="Breakfast, lunch, dinner, or how your body felt today..."
            className="w-full p-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
          />
        </section>
      </div>
    </div>
  );
}

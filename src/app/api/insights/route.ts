import { NextResponse } from "next/server";
import { withAuth } from "@/lib/api-utils";
import { getDb } from "@/lib/db";
import { getLastNDays, todayISO } from "@/lib/dates";
import { computeHabitStreaks, HabitRow } from "@/lib/streaks";

export async function GET() {
  return withAuth(async (user) => {
    const db = getDb();
    const today = todayISO();
    const last7 = getLastNDays(7, today);
    const last30 = getLastNDays(30, today);

    const habits = db
      .prepare("SELECT * FROM habits WHERE user_id = ?")
      .all(user.id) as unknown as HabitRow[];
    const habitLogs = db
      .prepare("SELECT habit_id, date FROM habit_logs WHERE user_id = ? AND completed = 1")
      .all(user.id) as unknown as { habit_id: string; date: string }[];

    const logsByHabit = new Map<string, Set<string>>();
    for (const l of habitLogs) {
      if (!logsByHabit.has(l.habit_id)) logsByHabit.set(l.habit_id, new Set());
      logsByHabit.get(l.habit_id)!.add(l.date);
    }

    let bestCurrentStreak = 0;
    let bestLongestStreak = 0;
    for (const h of habits) {
      const { currentStreak, longestStreak } = computeHabitStreaks(
        logsByHabit.get(h.id) || new Set(),
        today
      );
      if (currentStreak > bestCurrentStreak) bestCurrentStreak = currentStreak;
      if (longestStreak > bestLongestStreak) bestLongestStreak = longestStreak;
    }

    // 30-day habit completion rate
    const last30Set = new Set(last30);
    const logsLast30 = habitLogs.filter((l) => last30Set.has(l.date)).length;
    const possibleLast30 = habits.length * 30;
    const habitCompletionRate =
      possibleLast30 > 0 ? Math.round((logsLast30 / possibleLast30) * 100) : 0;

    // Weekly productivity (tasks completed per day in last 7 days)
    const tasks = db
      .prepare("SELECT completed, completed_at FROM tasks WHERE user_id = ?")
      .all(user.id) as unknown as { completed: number; completed_at: string }[];
    const weeklyProductivity = last7.map((d) => {
      const tasksDone = tasks.filter(
        (t) => t.completed === 1 && String(t.completed_at || "").startsWith(d)
      ).length;
      const habitsDone = habitLogs.filter((l) => l.date === d).length;
      const dt = new Date(`${d}T12:00:00`);
      return {
        date: d,
        label: dt.toLocaleDateString("en-US", { weekday: "short" }),
        habitsDone,
        tasksDone,
      };
    });

    // Monthly consistency (last 30 days)
    const monthlyConsistency = last30.map((d) => {
      const count = habitLogs.filter((l) => l.date === d).length;
      const pct = habits.length > 0 ? Math.round((count / habits.length) * 100) : 0;
      return { date: d, pct, count };
    });

    // Mood trends (last 14 days)
    const moods = db
      .prepare("SELECT date, mood, intensity FROM moods WHERE user_id = ? ORDER BY date DESC LIMIT 30")
      .all(user.id) as unknown as { date: string; mood: string; intensity: number }[];
    const moodCounts: Record<string, number> = {};
    for (const m of moods) {
      moodCounts[m.mood] = (moodCounts[m.mood] || 0) + 1;
    }

    // Wellness trends (last 14 days)
    const wellnessRows = db
      .prepare("SELECT date, water_ml, sleep_hours, exercise_minutes FROM wellness_logs WHERE user_id = ? ORDER BY date ASC LIMIT 30")
      .all(user.id) as unknown as {
      date: string;
      water_ml: number;
      sleep_hours: number;
      exercise_minutes: number;
    }[];

    // Goals completion rate
    const goals = db
      .prepare("SELECT completed, progress FROM goals WHERE user_id = ?")
      .all(user.id) as unknown as { completed: number; progress: number }[];
    const completedGoals = goals.filter((g) => g.completed === 1).length;
    const goalCompletionRate =
      goals.length > 0 ? Math.round((completedGoals / goals.length) * 100) : 0;

    // Achievements / Milestones computed from real records
    const journalCount = (
      db.prepare("SELECT COUNT(*) as c FROM journal_entries WHERE user_id = ?").get(user.id) as {
        c: number;
      }
    ).c;

    const achievements = [
      {
        id: "first-habit",
        title: "First Gentle Step",
        description: "Complete your first habit check-in",
        unlocked: habitLogs.length >= 1,
        progress: Math.min(1, habitLogs.length),
        target: 1,
      },
      {
        id: "streak-7",
        title: "7-Day Rhythm",
        description: "Reach a 7-day streak on any habit",
        unlocked: bestLongestStreak >= 7,
        progress: Math.min(7, bestLongestStreak),
        target: 7,
      },
      {
        id: "journal-5",
        title: "Mindful Writer",
        description: "Write 5 journal entries",
        unlocked: journalCount >= 5,
        progress: Math.min(5, journalCount),
        target: 5,
      },
      {
        id: "goal-done",
        title: "Dream Achiever",
        description: "Complete your first personal goal",
        unlocked: completedGoals >= 1,
        progress: Math.min(1, completedGoals),
        target: 1,
      },
    ];

    return NextResponse.json({
      habitCompletionRate,
      currentStreak: bestCurrentStreak,
      longestStreak: bestLongestStreak,
      goalCompletionRate,
      totalHabits: habits.length,
      totalCompletedTasks: tasks.filter((t) => t.completed === 1).length,
      weeklyProductivity,
      monthlyConsistency,
      moodTrends: moods.slice(0, 14).reverse(),
      moodCounts,
      wellnessTrends: wellnessRows.slice(-14),
      achievements,
    });
  });
}

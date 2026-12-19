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

    // Habits
    const habits = db
      .prepare("SELECT * FROM habits WHERE user_id = ? ORDER BY created_at ASC")
      .all(user.id) as unknown as HabitRow[];
    const habitLogs = db
      .prepare("SELECT habit_id, date FROM habit_logs WHERE user_id = ? AND completed = 1")
      .all(user.id) as unknown as { habit_id: string; date: string }[];

    const logsByHabit = new Map<string, Set<string>>();
    for (const l of habitLogs) {
      if (!logsByHabit.has(l.habit_id)) logsByHabit.set(l.habit_id, new Set());
      logsByHabit.get(l.habit_id)!.add(l.date);
    }

    const enrichedHabits = habits.map((h) => {
      const set = logsByHabit.get(h.id) || new Set<string>();
      const { currentStreak } = computeHabitStreaks(set, today);
      return {
        id: h.id,
        title: h.title,
        category: h.category,
        color: h.color,
        reminder_time: h.reminder_time,
        completedToday: set.has(today),
        currentStreak,
      };
    });

    // Tasks
    const tasks = db
      .prepare(
        `SELECT * FROM tasks WHERE user_id = ?
         ORDER BY completed ASC,
           CASE priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END ASC,
           CASE WHEN due_date = '' THEN '9999-12-31' ELSE due_date END ASC`
      )
      .all(user.id) as Record<string, unknown>[];

    const activeTasks = tasks.filter((t) => Number(t.completed) === 0);
    const completedTasksToday = tasks.filter(
      (t) => Number(t.completed) === 1 && String(t.completed_at || "").startsWith(today)
    );

    // Routines today
    const routines = db
      .prepare("SELECT id, period, title, time_label FROM routines WHERE user_id = ?")
      .all(user.id) as unknown as { id: string; period: string; title: string; time_label: string }[];
    const routineLogsToday = db
      .prepare("SELECT routine_id FROM routine_logs WHERE user_id = ? AND date = ? AND completed = 1")
      .all(user.id, today) as unknown as { routine_id: string }[];
    const routineDoneSet = new Set(routineLogsToday.map((r) => r.routine_id));

    // Wellness today
    const wellness = db
      .prepare("SELECT * FROM wellness_logs WHERE user_id = ? AND date = ?")
      .get(user.id, today) as Record<string, unknown> | undefined;

    // Mood today
    const moodToday = db
      .prepare("SELECT * FROM moods WHERE user_id = ? AND date = ?")
      .get(user.id, today);

    // Goals
    const goals = db
      .prepare("SELECT id, title, progress, timeframe, deadline, completed FROM goals WHERE user_id = ? ORDER BY completed ASC, created_at DESC")
      .all(user.id) as Record<string, unknown>[];

    // Upcoming events / reminders (today and future, limit 5)
    const upcomingEvents = db
      .prepare("SELECT * FROM events WHERE user_id = ? AND date >= ? ORDER BY date ASC, time ASC LIMIT 5")
      .all(user.id, today);

    // Weekly progress overview (last 7 days habit completion %)
    const weeklyOverview = last7.map((d) => {
      const doneCount = habitLogs.filter((l) => l.date === d).length;
      const pct = habits.length > 0 ? Math.round((doneCount / habits.length) * 100) : 0;
      const dt = new Date(`${d}T12:00:00`);
      const label = dt.toLocaleDateString("en-US", { weekday: "short" });
      return { date: d, label, completed: doneCount, total: habits.length, pct };
    });

    // Daily progress percentage across habits + routines + today's tasks
    const totalHabitCount = enrichedHabits.length;
    const doneHabitCount = enrichedHabits.filter((h) => h.completedToday).length;
    const totalRoutineCount = routines.length;
    const doneRoutineCount = routines.filter((r) => routineDoneSet.has(r.id)).length;
    const dueTodayTasks = tasks.filter((t) => String(t.due_date || "") === today);
    const doneTodayTasks = dueTodayTasks.filter((t) => Number(t.completed) === 1);

    const denom = totalHabitCount + totalRoutineCount + dueTodayTasks.length;
    const num = doneHabitCount + doneRoutineCount + doneTodayTasks.length;
    const dailyProgressPct = denom > 0 ? Math.round((num / denom) * 100) : 0;

    return NextResponse.json({
      today,
      dailyProgressPct,
      habits: enrichedHabits,
      activeTasks: activeTasks.slice(0, 6),
      totalActiveTasks: activeTasks.length,
      completedTasksTodayCount: completedTasksToday.length,
      routinesSummary: {
        total: totalRoutineCount,
        completed: doneRoutineCount,
      },
      wellness: wellness
        ? {
            water_ml: Number(wellness.water_ml || 0),
            sleep_hours: Number(wellness.sleep_hours || 0),
            sleep_quality: Number(wellness.sleep_quality || 3),
            skincare_am: Boolean(wellness.skincare_am),
            skincare_pm: Boolean(wellness.skincare_pm),
            self_care_items: JSON.parse(String(wellness.self_care_items || "[]")),
            is_rest_day: Boolean(wellness.is_rest_day),
          }
        : {
            water_ml: 0,
            sleep_hours: 0,
            sleep_quality: 3,
            skincare_am: false,
            skincare_pm: false,
            self_care_items: [],
            is_rest_day: false,
          },
      moodToday: moodToday || null,
      goals: goals.slice(0, 4),
      upcomingEvents,
      weeklyOverview,
    });
  });
}

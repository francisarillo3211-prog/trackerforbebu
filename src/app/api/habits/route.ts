import { NextRequest, NextResponse } from "next/server";
import { withAuth, uid } from "@/lib/api-utils";
import { getDb } from "@/lib/db";
import { computeHabitStreaks, HabitRow } from "@/lib/streaks";
import { todayISO } from "@/lib/dates";

export async function GET(req: NextRequest) {
  return withAuth(async (user) => {
    const db = getDb();
    const date = req.nextUrl.searchParams.get("date") || todayISO();

    const habits = db
      .prepare("SELECT * FROM habits WHERE user_id = ? ORDER BY created_at ASC")
      .all(user.id) as unknown as HabitRow[];

    const logs = db
      .prepare("SELECT habit_id, date FROM habit_logs WHERE user_id = ? AND completed = 1")
      .all(user.id) as unknown as { habit_id: string; date: string }[];

    const logsByHabit = new Map<string, Set<string>>();
    for (const l of logs) {
      if (!logsByHabit.has(l.habit_id)) logsByHabit.set(l.habit_id, new Set());
      logsByHabit.get(l.habit_id)!.add(l.date);
    }

    const enriched = habits.map((h) => {
      const set = logsByHabit.get(h.id) || new Set<string>();
      const { currentStreak, longestStreak } = computeHabitStreaks(set, todayISO());
      return {
        ...h,
        schedule_days: JSON.parse(h.schedule_days || "[0,1,2,3,4,5,6]"),
        completedToday: set.has(date),
        completedDates: Array.from(set).sort(),
        currentStreak,
        longestStreak,
        totalCompletions: set.size,
      };
    });

    return NextResponse.json({ habits: enriched, date });
  });
}

export async function POST(req: NextRequest) {
  return withAuth(async (user) => {
    const body = await req.json();
    const title = String(body.title || "").trim();
    if (!title) {
      return NextResponse.json({ error: "Habit title is required." }, { status: 400 });
    }

    const id = uid();
    const category = String(body.category || "Wellness").trim();
    const schedule_type = ["daily", "weekly", "custom"].includes(body.schedule_type)
      ? body.schedule_type
      : "daily";
    const schedule_days = Array.isArray(body.schedule_days)
      ? JSON.stringify(body.schedule_days)
      : "[0,1,2,3,4,5,6]";
    const target_per_week = Math.max(1, Math.min(7, Number(body.target_per_week) || 7));
    const color = ["rose", "lavender", "sage", "peach"].includes(body.color) ? body.color : "rose";
    const reminder_time = String(body.reminder_time || "");
    const now = new Date().toISOString();

    const db = getDb();
    db.prepare(
      `INSERT INTO habits (id, user_id, title, category, schedule_type, schedule_days, target_per_week, color, reminder_time, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, user.id, title, category, schedule_type, schedule_days, target_per_week, color, reminder_time, now);

    return NextResponse.json({ id, ok: true }, { status: 201 });
  });
}

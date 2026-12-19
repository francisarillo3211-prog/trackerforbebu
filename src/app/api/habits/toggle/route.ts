import { NextRequest, NextResponse } from "next/server";
import { withAuth, uid } from "@/lib/api-utils";
import { getDb } from "@/lib/db";
import { todayISO } from "@/lib/dates";

export async function POST(req: NextRequest) {
  return withAuth(async (user) => {
    const body = await req.json();
    const habitId = String(body.habitId || "");
    const date = String(body.date || todayISO());

    const db = getDb();
    const habit = db
      .prepare("SELECT id FROM habits WHERE id = ? AND user_id = ?")
      .get(habitId, user.id);
    if (!habit) {
      return NextResponse.json({ error: "Habit not found." }, { status: 404 });
    }

    const existing = db
      .prepare("SELECT id, completed FROM habit_logs WHERE habit_id = ? AND date = ? AND user_id = ?")
      .get(habitId, date, user.id) as { id: string; completed: number } | undefined;

    if (existing) {
      const next = existing.completed ? 0 : 1;
      db.prepare("UPDATE habit_logs SET completed = ? WHERE id = ?").run(next, existing.id);
      return NextResponse.json({ completed: Boolean(next) });
    } else {
      db.prepare(
        "INSERT INTO habit_logs (id, user_id, habit_id, date, completed) VALUES (?, ?, ?, ?, 1)"
      ).run(uid(), user.id, habitId, date);
      return NextResponse.json({ completed: true });
    }
  });
}

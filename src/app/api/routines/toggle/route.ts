import { NextRequest, NextResponse } from "next/server";
import { withAuth, uid } from "@/lib/api-utils";
import { getDb } from "@/lib/db";
import { todayISO } from "@/lib/dates";

export async function POST(req: NextRequest) {
  return withAuth(async (user) => {
    const body = await req.json();
    const routineId = String(body.routineId || "");
    const date = String(body.date || todayISO());

    const db = getDb();
    const item = db
      .prepare("SELECT id FROM routines WHERE id = ? AND user_id = ?")
      .get(routineId, user.id);
    if (!item) return NextResponse.json({ error: "Not found." }, { status: 404 });

    const existing = db
      .prepare("SELECT id, completed FROM routine_logs WHERE routine_id = ? AND date = ? AND user_id = ?")
      .get(routineId, date, user.id) as { id: string; completed: number } | undefined;

    if (existing) {
      const next = existing.completed ? 0 : 1;
      db.prepare("UPDATE routine_logs SET completed = ? WHERE id = ?").run(next, existing.id);
      return NextResponse.json({ completed: Boolean(next) });
    } else {
      db.prepare(
        "INSERT INTO routine_logs (id, user_id, routine_id, date, completed) VALUES (?, ?, ?, ?, 1)"
      ).run(uid(), user.id, routineId, date);
      return NextResponse.json({ completed: true });
    }
  });
}

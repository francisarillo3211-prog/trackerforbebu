import { NextRequest, NextResponse } from "next/server";
import { withAuth, uid } from "@/lib/api-utils";
import { getDb } from "@/lib/db";
import { todayISO, getLastNDays } from "@/lib/dates";

export async function GET(req: NextRequest) {
  return withAuth(async (user) => {
    const db = getDb();
    const date = req.nextUrl.searchParams.get("date") || todayISO();

    const routines = db
      .prepare("SELECT * FROM routines WHERE user_id = ? ORDER BY sort_order ASC, time_label ASC")
      .all(user.id) as unknown as {
      id: string;
      period: string;
      title: string;
      time_label: string;
      sort_order: number;
      is_recurring: number;
      created_at: string;
    }[];

    const logs = db
      .prepare("SELECT routine_id, date FROM routine_logs WHERE user_id = ? AND completed = 1")
      .all(user.id) as unknown as { routine_id: string; date: string }[];

    const todayDone = new Set(logs.filter((l) => l.date === date).map((l) => l.routine_id));
    const last7 = new Set(getLastNDays(7, todayISO()));

    const enriched = routines.map((r) => {
      const rLogs = logs.filter((l) => l.routine_id === r.id && last7.has(l.date));
      return {
        ...r,
        is_recurring: Boolean(r.is_recurring),
        completedToday: todayDone.has(r.id),
        weeklyConsistency: Math.round((rLogs.length / 7) * 100),
      };
    });

    return NextResponse.json({ routines: enriched, date });
  });
}

export async function POST(req: NextRequest) {
  return withAuth(async (user) => {
    const body = await req.json();
    const title = String(body.title || "").trim();
    const period = ["morning", "afternoon", "evening", "night"].includes(body.period)
      ? body.period
      : "morning";
    const time_label = String(body.time_label || "08:00");
    const is_recurring = body.is_recurring !== undefined ? (body.is_recurring ? 1 : 0) : 1;

    if (!title) {
      return NextResponse.json({ error: "Activity title is required." }, { status: 400 });
    }

    const db = getDb();
    const maxOrder = db
      .prepare("SELECT MAX(sort_order) as m FROM routines WHERE user_id = ? AND period = ?")
      .get(user.id, period) as { m: number | null };

    const id = uid();
    db.prepare(
      `INSERT INTO routines (id, user_id, period, title, time_label, sort_order, is_recurring, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, user.id, period, title, time_label, (maxOrder?.m ?? -1) + 1, is_recurring, new Date().toISOString());

    return NextResponse.json({ id, ok: true }, { status: 201 });
  });
}

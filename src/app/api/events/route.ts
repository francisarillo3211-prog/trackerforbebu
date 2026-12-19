import { NextRequest, NextResponse } from "next/server";
import { withAuth, uid } from "@/lib/api-utils";
import { getDb } from "@/lib/db";
import { todayISO } from "@/lib/dates";

export async function GET() {
  return withAuth(async (user) => {
    const db = getDb();
    const events = db
      .prepare("SELECT * FROM events WHERE user_id = ? ORDER BY date ASC, time ASC")
      .all(user.id);
    return NextResponse.json({ events });
  });
}

export async function POST(req: NextRequest) {
  return withAuth(async (user) => {
    const body = await req.json();
    const title = String(body.title || "").trim();
    if (!title) return NextResponse.json({ error: "Event title is required." }, { status: 400 });

    const date = String(body.date || todayISO());
    const time = String(body.time || "");
    const type = ["event", "birthday", "deadline", "reminder"].includes(body.type)
      ? body.type
      : "event";
    const recurring = ["none", "weekly", "monthly", "yearly"].includes(body.recurring)
      ? body.recurring
      : "none";
    const notes = String(body.notes || "");

    const id = uid();
    const db = getDb();
    db.prepare(
      `INSERT INTO events (id, user_id, title, date, time, type, recurring, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, user.id, title, date, time, type, recurring, notes, new Date().toISOString());

    return NextResponse.json({ id, ok: true }, { status: 201 });
  });
}

export async function DELETE(req: NextRequest) {
  return withAuth(async (user) => {
    const id = req.nextUrl.searchParams.get("id") || "";
    const db = getDb();
    const res = db.prepare("DELETE FROM events WHERE id = ? AND user_id = ?").run(id, user.id);
    if (res.changes === 0) return NextResponse.json({ error: "Event not found." }, { status: 404 });
    return NextResponse.json({ ok: true });
  });
}

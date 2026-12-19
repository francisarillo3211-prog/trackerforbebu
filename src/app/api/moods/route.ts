import { NextRequest, NextResponse } from "next/server";
import { withAuth, uid } from "@/lib/api-utils";
import { getDb } from "@/lib/db";
import { todayISO } from "@/lib/dates";

const VALID_MOODS = [
  "Happy",
  "Loved",
  "Calm",
  "Productive",
  "Tired",
  "Stressed",
  "Sad",
  "Anxious",
  "Overwhelmed",
];

export async function GET() {
  return withAuth(async (user) => {
    const db = getDb();
    const moods = db
      .prepare("SELECT * FROM moods WHERE user_id = ? ORDER BY date DESC LIMIT 90")
      .all(user.id);
    return NextResponse.json({ moods });
  });
}

export async function POST(req: NextRequest) {
  return withAuth(async (user) => {
    const body = await req.json();
    const date = String(body.date || todayISO());
    const mood = VALID_MOODS.includes(body.mood) ? body.mood : "Calm";
    const intensity = Math.max(1, Math.min(5, Number(body.intensity) || 3));
    const notes = String(body.notes || "");
    const reflection = String(body.reflection || "");

    const db = getDb();
    const existing = db
      .prepare("SELECT id FROM moods WHERE user_id = ? AND date = ?")
      .get(user.id, date) as { id: string } | undefined;

    if (existing) {
      db.prepare(
        "UPDATE moods SET mood = ?, intensity = ?, notes = ?, reflection = ? WHERE id = ?"
      ).run(mood, intensity, notes, reflection, existing.id);
      return NextResponse.json({ id: existing.id, ok: true });
    } else {
      const id = uid();
      db.prepare(
        `INSERT INTO moods (id, user_id, date, mood, intensity, notes, reflection, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(id, user.id, date, mood, intensity, notes, reflection, new Date().toISOString());
      return NextResponse.json({ id, ok: true }, { status: 201 });
    }
  });
}

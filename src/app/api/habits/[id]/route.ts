import { NextRequest, NextResponse } from "next/server";
import { withAuth } from "@/lib/api-utils";
import { getDb } from "@/lib/db";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  return withAuth(async (user) => {
    const { id } = await context.params;
    const body = await req.json();
    const db = getDb();

    const existing = db
      .prepare("SELECT * FROM habits WHERE id = ? AND user_id = ?")
      .get(id, user.id) as Record<string, unknown> | undefined;
    if (!existing) {
      return NextResponse.json({ error: "Habit not found." }, { status: 404 });
    }

    const title = body.title !== undefined ? String(body.title).trim() : String(existing.title);
    if (!title) {
      return NextResponse.json({ error: "Habit title cannot be empty." }, { status: 400 });
    }

    const category = body.category !== undefined ? String(body.category) : String(existing.category);
    const schedule_type =
      body.schedule_type !== undefined ? String(body.schedule_type) : String(existing.schedule_type);
    const schedule_days = Array.isArray(body.schedule_days)
      ? JSON.stringify(body.schedule_days)
      : String(existing.schedule_days);
    const target_per_week =
      body.target_per_week !== undefined
        ? Math.max(1, Math.min(7, Number(body.target_per_week) || 7))
        : Number(existing.target_per_week);
    const color = body.color !== undefined ? String(body.color) : String(existing.color);
    const reminder_time =
      body.reminder_time !== undefined ? String(body.reminder_time) : String(existing.reminder_time);

    db.prepare(
      `UPDATE habits SET title = ?, category = ?, schedule_type = ?, schedule_days = ?, target_per_week = ?, color = ?, reminder_time = ?
       WHERE id = ? AND user_id = ?`
    ).run(title, category, schedule_type, schedule_days, target_per_week, color, reminder_time, id, user.id);

    return NextResponse.json({ ok: true });
  });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  return withAuth(async (user) => {
    const { id } = await context.params;
    const db = getDb();
    const result = db.prepare("DELETE FROM habits WHERE id = ? AND user_id = ?").run(id, user.id);
    if (result.changes === 0) {
      return NextResponse.json({ error: "Habit not found." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  });
}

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
      .prepare("SELECT * FROM routines WHERE id = ? AND user_id = ?")
      .get(id, user.id) as Record<string, unknown> | undefined;
    if (!existing) {
      return NextResponse.json({ error: "Routine item not found." }, { status: 404 });
    }

    const title = body.title !== undefined ? String(body.title).trim() : String(existing.title);
    if (!title) return NextResponse.json({ error: "Title cannot be empty." }, { status: 400 });
    const period = body.period !== undefined ? String(body.period) : String(existing.period);
    const time_label =
      body.time_label !== undefined ? String(body.time_label) : String(existing.time_label);
    const sort_order =
      body.sort_order !== undefined ? Number(body.sort_order) : Number(existing.sort_order);
    const is_recurring =
      body.is_recurring !== undefined ? (body.is_recurring ? 1 : 0) : Number(existing.is_recurring);

    db.prepare(
      `UPDATE routines SET title = ?, period = ?, time_label = ?, sort_order = ?, is_recurring = ?
       WHERE id = ? AND user_id = ?`
    ).run(title, period, time_label, sort_order, is_recurring, id, user.id);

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
    const res = db.prepare("DELETE FROM routines WHERE id = ? AND user_id = ?").run(id, user.id);
    if (res.changes === 0) return NextResponse.json({ error: "Not found." }, { status: 404 });
    return NextResponse.json({ ok: true });
  });
}
